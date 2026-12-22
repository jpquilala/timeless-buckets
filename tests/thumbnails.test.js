import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { thumbnails, withVideoSource } from "../server/thumbnails.js";

const source = await fs.readFile("server/synthetic.webm");
const video = {
  id: "frame-test",
  fileId: "source",
  size: source.length,
  mime: "video/webm",
};
function dimensions(jpeg) {
  for (let i = 2; i < jpeg.length;) {
    assert.equal(jpeg[i], 0xff);
    const marker = jpeg[i + 1],
      length = jpeg.readUInt16BE(i + 2);
    if ([0xc0, 0xc1, 0xc2].includes(marker))
      return {
        height: jpeg.readUInt16BE(i + 5),
        width: jpeg.readUInt16BE(i + 7),
      };
    i += length + 2;
  }
  throw new Error("JPEG has no dimensions");
}

test("extracts a real frame, coalesces work, persists a private cache, and leaves the original intact", async (t) => {
  const dir = await fs.mkdtemp(
    path.join(os.tmpdir(), "courtvault-thumbnails-"),
  );
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const original = Buffer.from(source);
  const requests = [];
  const files = {
    async read(v, start, end) {
      requests.push([start, end]);
      return Readable.from(source.subarray(start, end + 1));
    },
  };
  const cache = thumbnails(dir, files, () => true);
  const [a, b] = await Promise.all([cache.get(video), cache.get(video)]);
  assert.ok(
    a,
    "FFmpeg must produce an actual JPEG, not the fallback illustration",
  );
  assert.equal(a.readUInt16BE(0), 0xffd8);
  assert.deepEqual(dimensions(a), { width: 640, height: 360 });
  assert.deepEqual(a, b);
  assert.ok(requests.length > 0, "The decoder must read original video bytes");
  assert.deepEqual(source, original);
  const count = requests.length;
  assert.deepEqual(await cache.get(video), a);
  assert.equal(
    requests.length,
    count,
    "A cached preview must not decode again",
  );
  const restarted = thumbnails(
    dir,
    {
      read() {
        throw new Error("Must use cache");
      },
    },
    () => true,
  );
  assert.deepEqual(await restarted.get(video), a);
  const cached = await fs.readdir(path.join(dir, ".thumbnails"));
  assert.equal(cached.length, 1);
  assert.equal(
    (await fs.stat(path.join(dir, ".thumbnails", cached[0]))).mode & 0o777,
    0o600,
  );
  await cache.remove(video);
  assert.deepEqual(await fs.readdir(path.join(dir, ".thumbnails")), []);
});

test("decoder source is loopback-only, requires a separate worker credential, and supports seeking", async () => {
  await withVideoSource(
    video,
    {
      async read(v, start, end) {
        return Readable.from(source.subarray(start, end + 1));
      },
    },
    async ({ url, credential }) => {
      assert.equal(new URL(url).hostname, "127.0.0.1");
      assert.equal((await fetch(url)).status, 403);
      assert.equal(
        (await fetch(url, { headers: { "X-CourtVault-Worker": "wrong" } }))
          .status,
        403,
      );
      const r = await fetch(url, {
        headers: { "X-CourtVault-Worker": credential, Range: "bytes=10-99" },
      });
      assert.equal(r.status, 206);
      assert.equal(
        r.headers.get("content-range"),
        `bytes 10-99/${source.length}`,
      );
      assert.deepEqual(
        Buffer.from(await r.arrayBuffer()),
        source.subarray(10, 100),
      );
      assert.equal(
        (
          await fetch(url, {
            headers: {
              "X-CourtVault-Worker": credential,
              Range: "bytes=999999999-",
            },
          })
        ).status,
        416,
      );
    },
  );
});

test("unsupported video returns a neutral fallback signal and retries are throttled", async (t) => {
  const dir = await fs.mkdtemp(
    path.join(os.tmpdir(), "courtvault-bad-thumbnail-"),
  );
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  let reads = 0;
  const invalid = Buffer.from("This is not a video");
  const cache = thumbnails(
    dir,
    {
      async read(v, start, end) {
        reads++;
        return Readable.from(invalid.subarray(start, end + 1));
      },
    },
    () => true,
  );
  const v = { ...video, size: invalid.length };
  assert.equal(await cache.get(v), null);
  const count = reads;
  assert.ok(count > 0);
  assert.equal(await cache.get(v), null);
  assert.equal(reads, count);
});

test("a deleted source cannot publish a cached frame after decoding", async (t) => {
  const dir = await fs.mkdtemp(
    path.join(os.tmpdir(), "courtvault-deleted-thumbnail-"),
  );
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const cache = thumbnails(
    dir,
    {
      async read(v, start, end) {
        return Readable.from(source.subarray(start, end + 1));
      },
    },
    () => false,
  );
  assert.equal(await cache.get(video), null);
  assert.deepEqual(await fs.readdir(dir), []);
});

test("extracts H.264 MP4 frames and falls back to the first frame for sub-second video", async (t) => {
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  const { default: binary } = await import("ffmpeg-static");
  const dir = await fs.mkdtemp(
    path.join(os.tmpdir(), "courtvault-video-formats-"),
  );
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  for (const [name, args, mime] of [
    ["phone.mp4", ["-c:v", "libx264", "-pix_fmt", "yuv420p"], "video/mp4"],
    ["short.webm", ["-t", "0.2", "-c", "copy"], "video/webm"],
  ]) {
    const file = path.join(dir, name);
    await promisify(execFile)(
      process.env.FFMPEG_PATH || binary,
      [
        "-loglevel",
        "error",
        "-i",
        path.resolve("server/synthetic.webm"),
        ...args,
        file,
      ],
      { timeout: 15000 },
    );
    const original = await fs.readFile(file);
    const v = { id: name, fileId: name, mime, size: original.length };
    const cache = thumbnails(
      dir,
      {
        async read(video, start, end) {
          return Readable.from(original.subarray(start, end + 1));
        },
      },
      () => true,
    );
    const jpeg = await cache.get(v);
    assert.ok(jpeg, `${name} must provide a frame`);
    assert.deepEqual(dimensions(jpeg), { width: 640, height: 360 });
    assert.deepEqual(await fs.readFile(file), original);
  }
});
