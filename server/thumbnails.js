import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import ffmpegStatic from "ffmpeg-static";

export const unavailablePreview = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><rect width="640" height="360" fill="#292d27"/><g fill="none" stroke="#aeb5a7" stroke-width="3"><rect x="288" y="128" width="64" height="48" rx="9"/><path d="m352 142 20-10v40l-20-10"/></g><text x="320" y="220" text-anchor="middle" fill="#c6ccbf" font-family="sans-serif" font-size="16">Video preview unavailable</text></svg>`;

// The decoder sees only a temporary, loopback-only source with a separate worker
// credential. It can seek through authenticated storage without staging a full
// game on disk or receiving the Drive credential. This URL never reaches clients.
export async function withVideoSource(video, files, action) {
  const credential = randomBytes(32).toString("hex");
  const controller = new AbortController();
  let transferred = 0;
  const server = createServer(async (req, res) => {
    if (
      req.url !== "/source" ||
      req.headers["x-courtvault-worker"] !== credential ||
      !["GET", "HEAD"].includes(req.method)
    ) {
      res.writeHead(403).end();
      return;
    }
    let start = 0,
      end = video.size - 1;
    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (!match) {
        res.writeHead(416).end();
        return;
      }
      start = Number(match[1]);
      if (match[2]) end = Math.min(end, Number(match[2]));
      if (!Number.isSafeInteger(start) || start > end || start < 0) {
        res.writeHead(416, { "Content-Range": `bytes */${video.size}` }).end();
        return;
      }
    }
    const headers = {
      "Content-Type": video.mime,
      "Content-Length": end - start + 1,
      "Accept-Ranges": "bytes",
    };
    if (range) headers["Content-Range"] = `bytes ${start}-${end}/${video.size}`;
    if (req.method === "HEAD") {
      res.writeHead(range ? 206 : 200, headers).end();
      return;
    }
    const readController = new AbortController();
    const abortRead = () => readController.abort();
    controller.signal.addEventListener("abort", abortRead, { once: true });
    res.on("close", abortRead);
    try {
      const input = await files.read(video, start, end, {
        signal: readController.signal,
      });
      res.writeHead(range ? 206 : 200, headers);
      input.on("data", (chunk) => {
        transferred += chunk.length;
        if (transferred > 128 * 1024 * 1024)
          input.destroy(new Error("Preview read budget exceeded"));
      });
      input.on("error", () => res.destroy());
      res.on("close", () => input.destroy());
      input.on("close", () =>
        controller.signal.removeEventListener("abort", abortRead),
      );
      input.pipe(res);
    } catch {
      controller.signal.removeEventListener("abort", abortRead);
      if (!res.headersSent) res.writeHead(502).end();
      else res.destroy();
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const deadline = setTimeout(() => {
    controller.abort();
    server.closeAllConnections();
  }, 25000);
  try {
    return await action({
      url: `http://127.0.0.1:${server.address().port}/source`,
      credential,
    });
  } finally {
    clearTimeout(deadline);
    controller.abort();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

function frame(source, seconds) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.env.FFMPEG_PATH || ffmpegStatic || "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-nostdin",
        "-threads",
        "2",
        "-max_alloc",
        "67108864",
        "-rw_timeout",
        "10000000",
        "-protocol_whitelist",
        "http,tcp",
        "-format_whitelist",
        "mov,matroska,webm,avi,mpegts,mpeg,ogg,flv,asf,h264,hevc,m4v",
        "-headers",
        `X-CourtVault-Worker: ${source.credential}\r\n`,
        "-ss",
        String(seconds),
        "-i",
        source.url,
        "-map",
        "0:v:0",
        "-an",
        "-sn",
        "-dn",
        "-frames:v",
        "1",
        "-threads",
        "2",
        "-vf",
        "scale=640:360:force_original_aspect_ratio=decrease,setsar=1",
        "-c:v",
        "mjpeg",
        "-q:v",
        "3",
        "-f",
        "image2pipe",
        "pipe:1",
      ],
      { stdio: ["ignore", "pipe", "pipe"], windowsHide: true },
    );
    const chunks = [];
    let size = 0;
    const deadline = setTimeout(() => child.kill("SIGKILL"), 20000);
    child.stdout.on("data", (chunk) => {
      size += chunk.length;
      if (size > 2 * 1024 * 1024) child.kill("SIGKILL");
      else chunks.push(chunk);
    });
    // Drain decoder diagnostics, which are never returned to customers.
    child.stderr.resume();
    child.once("error", (error) => {
      clearTimeout(deadline);
      reject(error);
    });
    child.once("close", (code) => {
      clearTimeout(deadline);
      const jpeg = Buffer.concat(chunks);
      if (
        code !== 0 ||
        size > 2 * 1024 * 1024 ||
        jpeg.length < 4 ||
        jpeg.readUInt16BE(0) !== 0xffd8 ||
        jpeg.readUInt16BE(jpeg.length - 2) !== 0xffd9
      ) {
        reject(new Error("A frame could not be extracted"));
      } else resolve(jpeg);
    });
  });
}

export function thumbnails(dir, files, isCurrent) {
  const cache = path.join(dir, ".thumbnails");
  const pending = new Map(),
    failures = new Map(),
    queue = [];
  let active = 0;
  const key = (video) =>
    createHash("sha256")
      .update(JSON.stringify([video.id, video.fileId]))
      .digest("hex");
  function pump() {
    while (active < 2 && queue.length) {
      const job = queue.shift();
      active++;
      Promise.resolve()
        .then(job.run)
        .then(job.resolve, job.reject)
        .finally(() => {
          active--;
          pump();
        });
    }
  }
  function schedule(run) {
    if (queue.length >= 32)
      return Promise.reject(new Error("Preview queue is busy"));
    return new Promise((resolve, reject) => {
      queue.push({ run, resolve, reject });
      pump();
    });
  }
  return {
    async get(video) {
      const id = key(video),
        file = path.join(cache, `${id}.jpg`);
      try {
        return await fs.readFile(file);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      if ((failures.get(id) || 0) > Date.now()) return null;
      if (pending.has(id)) return pending.get(id);
      const job = schedule(async () => {
        const jpeg = await withVideoSource(video, files, async (source) => {
          try {
            return await frame(source, 1);
          } catch {
            return frame(source, 0);
          } // Includes videos shorter than one second.
        });
        if (!isCurrent(video)) return null;
        await fs.mkdir(cache, { recursive: true, mode: 0o700 });
        const temp = path.join(cache, `${id}.${randomUUID()}.tmp`);
        try {
          await fs.writeFile(temp, jpeg, { mode: 0o600 });
          if (isCurrent(video)) await fs.rename(temp, file);
          else return null;
          if (!isCurrent(video)) {
            await fs.rm(file, { force: true });
            return null;
          }
        } finally {
          await fs.rm(temp, { force: true });
        }
        return jpeg;
      })
        .catch(() => {
          if (failures.size > 1000) failures.clear();
          failures.set(id, Date.now() + 30000);
          return null;
        })
        .finally(() => pending.delete(id));
      pending.set(id, job);
      return job;
    },
    async remove(video) {
      const id = key(video);
      failures.delete(id);
      await fs.rm(path.join(cache, `${id}.jpg`), { force: true });
    },
  };
}
