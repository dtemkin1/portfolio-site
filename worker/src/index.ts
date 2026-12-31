import {
  alertsUrl,
  LIVE_CONFIG,
  type LiveFeed,
  nextDepartures,
  predictionsUrl,
  relevantAlerts,
} from "../../src/lib/live";

import { type GitHubEnv, githubRequest, readBuilding } from "./github";
import { serviceEnded } from "./night";
import { currentSong, type SpotifyEnv } from "./spotify";
import { edgeCache, logFailure, upstreamTimeout } from "./upstream";
import { readWeather, WEATHER_URL } from "./weather";
import { liveRadio, WMBR_INFO } from "./wmbr";

export interface Env extends SpotifyEnv, GitHubEnv {
  MBTA_KEY?: string;
}

const DJ = "Temkin";

const ALLOWED_ORIGINS = [
  /^https:\/\/(www\.)?diegotemkin\.com$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];

// Every visitor shares these cached upstream responses, so the APIs see one request per window.
const CACHE_SECONDS = {
  mbta: 30,
  schedules: 3600,
  weather: 600,
  github: 600,
  wmbr: 30,
  wmbrShow: 300,
};

// Visitors in one data center share the whole feed for a moment, so most polls fetch nothing.
const FEED_SECONDS = 15;
const FEED_KEY = "https://api.diegotemkin.com/__cache/live-feed";

async function upstream(
  url: string | Request,
  seconds: number,
): Promise<Response> {
  const response = await fetch(url, {
    cf: { cacheTtl: seconds, cacheEverything: true },
    signal: upstreamTimeout(),
  } as RequestInit);
  if (!response.ok) throw new Error(`Upstream ${response.status}`);
  return response;
}

async function readFeed(env: Env): Promise<LiveFeed> {
  const now = Date.now();
  const [trains, alerts, song, radio, night, weather, building] =
    await Promise.allSettled([
      upstream(predictionsUrl(env.MBTA_KEY), CACHE_SECONDS.mbta)
        .then((r) => r.json())
        .then((body) => nextDepartures(body, now)),
      upstream(alertsUrl(env.MBTA_KEY), CACHE_SECONDS.mbta)
        .then((r) => r.json())
        .then((body) => {
          if (!Array.isArray((body as { data?: unknown })?.data)) {
            throw new Error("Unexpected alerts response");
          }
          return relevantAlerts(body);
        }),
      LIVE_CONFIG.music ? currentSong(env) : Promise.resolve(null),
      upstream(WMBR_INFO, CACHE_SECONDS.wmbr)
        .then((r) => r.text())
        .then((xml) =>
          liveRadio(xml, DJ, (url) =>
            upstream(
              url,
              url.includes("cgi-bin/show")
                ? CACHE_SECONDS.wmbrShow
                : CACHE_SECONDS.wmbr,
            ).then((r) => r.text()),
          ),
        ),
      serviceEnded(
        now,
        (url) => upstream(url, CACHE_SECONDS.schedules).then((r) => r.json()),
        env.MBTA_KEY,
      ),
      upstream(WEATHER_URL, CACHE_SECONDS.weather)
        .then((r) => r.json())
        .then(readWeather),
      upstream(githubRequest(env.GITHUB_TOKEN), CACHE_SECONDS.github)
        .then((r) => r.json())
        .then((body) => readBuilding(body, now)),
    ]);
  const value = <T>(part: keyof LiveFeed, result: PromiseSettledResult<T>) => {
    if (result.status === "fulfilled") return result.value;
    logFailure(part, result.reason);
    return null;
  };
  return {
    at: now,
    trains: value("trains", trains),
    alerts: value("alerts", alerts),
    song: value("song", song),
    radio: value("radio", radio),
    night: value("night", night),
    weather: value("weather", weather),
    building: value("building", building),
  };
}

async function sharedFeed(env: Env): Promise<LiveFeed> {
  const cache = edgeCache();
  const hit = await cache?.match(new Request(FEED_KEY));
  if (hit) return hit.json();
  const feed = await readFeed(env);
  await cache?.put(
    new Request(FEED_KEY),
    Response.json(feed, {
      headers: { "Cache-Control": `max-age=${FEED_SECONDS}` },
    }),
  );
  return feed;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get("Origin") ?? "";
    if (!ALLOWED_ORIGINS.some((pattern) => pattern.test(origin))) {
      return new Response("Forbidden", { status: 403 });
    }
    if (new URL(request.url).pathname !== "/live") {
      return new Response("Not found", { status: 404 });
    }
    return Response.json(await sharedFeed(env), {
      headers: {
        "Access-Control-Allow-Origin": origin,
        "Cache-Control": "no-store",
        Vary: "Origin",
      },
    });
  },
};
