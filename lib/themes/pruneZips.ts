import "server-only";
import { ThemeVersion } from "@/models/theme-version";
import { ThemeZip } from "@/models/theme-zip";
import { pickLatestVersion } from "./compareVersions";
import { deleteZip } from "./zipStorage";

// The code comes from Git (owner 2026-12-01), so a theme needs only the ZIP its next audit reads: the newest stored ZIP of its latest
// version. Every other ZIP (its bytes in GridFS and its ThemeZip record) is dropped. Version records and audit results stay.

type ZipRow = { _id: unknown; themeVersionId: unknown; sizeBytes: number; gridFsFileId: unknown };

export async function planZipPrune(themeId: unknown): Promise<{ latestVersion: string | null; keep: ZipRow | null; drop: ZipRow[] }> {
  const versions = await ThemeVersion.find({ themeId }).select("version createdAt").lean<{ _id: unknown; version: string; createdAt: Date }[]>();
  const latest = pickLatestVersion(versions);
  if (!latest) return { latestVersion: null, keep: null, drop: [] };
  const zips = await ThemeZip.find({ themeVersionId: { $in: versions.map((v) => v._id) } })
    .select("themeVersionId sizeBytes gridFsFileId uploadedAt")
    .sort({ uploadedAt: -1 })
    .lean<ZipRow[]>();
  const keep = zips.find((z) => String(z.themeVersionId) === String(latest._id)) ?? null;
  return { latestVersion: latest.version, keep, drop: keep ? zips.filter((z) => z !== keep) : [] };
}

/** Deletes the ZIPs `planZipPrune` marks for a theme; a missing GridFS file is fine. Returns how many were removed. */
export async function pruneThemeZips(themeId: unknown): Promise<number> {
  const { drop } = await planZipPrune(themeId);
  for (const z of drop) {
    await deleteZip(String(z.gridFsFileId)).catch(() => undefined);
    await ThemeZip.deleteOne({ _id: z._id });
  }
  return drop.length;
}
