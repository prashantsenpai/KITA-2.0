import fs from "node:fs";
import path from "node:path";

export function resolveWorkspacePath(
  baseDir: string,
  requestedPath: string
): { ok: true; resolved: string; relative: string } | { ok: false; error: string } {
  const clean = (requestedPath || "").trim().replace(/^[/\\]+/, "");
  if (!clean || clean === ".") {
    const resolvedRoot = path.resolve(baseDir);
    return { ok: true, resolved: resolvedRoot, relative: "." };
  }

  const rootResolved = path.resolve(baseDir);
  const resolved = path.resolve(rootResolved, clean);

  if (resolved !== rootResolved && !resolved.startsWith(rootResolved + path.sep)) {
    return { ok: false, error: "Path escapes the JARVIS workspace boundary." };
  }

  const relative = path.relative(rootResolved, resolved).replace(/\\/g, "/");
  return { ok: true, resolved, relative };
}

export function listWorkspaceFiles(baseDir: string): Array<{
  path: string;
  size: number;
  updatedAt: number;
}> {
  const root = path.resolve(baseDir);
  if (!fs.existsSync(root)) {
    fs.mkdirSync(root, { recursive: true });
  }

  const results: Array<{ path: string; size: number; updatedAt: number }> = [];

  const walk = (dir: string) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (results.length >= 200) return;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const stat = fs.statSync(full);
        results.push({
          path: path.relative(root, full).replace(/\\/g, "/"),
          size: stat.size,
          updatedAt: stat.mtimeMs,
        });
      }
    }
  };

  walk(root);
  return results.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function executeWorkspaceFileOp(
  baseDir: string,
  action: "create" | "write" | "append" | "read" | "delete",
  filePath: string,
  content = ""
): {
  ok: boolean;
  path?: string;
  content?: string;
  bytes?: number;
  error?: string;
} {
  if (!fs.existsSync(baseDir)) {
    fs.mkdirSync(baseDir, { recursive: true });
  }

  const check = resolveWorkspacePath(baseDir, filePath);
  if (!check.ok) {
    return { ok: false, error: check.error };
  }
  if (check.relative === ".") {
    return { ok: false, error: "Please specify a file name." };
  }

  try {
    if (action === "create" || action === "write") {
      fs.mkdirSync(path.dirname(check.resolved), { recursive: true });
      fs.writeFileSync(check.resolved, content, "utf8");
      return {
        ok: true,
        path: check.relative,
        bytes: Buffer.byteLength(content, "utf8"),
      };
    }
    if (action === "append") {
      fs.mkdirSync(path.dirname(check.resolved), { recursive: true });
      fs.appendFileSync(check.resolved, content, "utf8");
      return {
        ok: true,
        path: check.relative,
        bytes: fs.statSync(check.resolved).size,
      };
    }
    if (action === "read") {
      if (!fs.existsSync(check.resolved) || !fs.statSync(check.resolved).isFile()) {
        return { ok: false, error: `File '${check.relative}' not found.` };
      }
      const data = fs.readFileSync(check.resolved, "utf8").slice(0, 32000);
      return { ok: true, path: check.relative, content: data };
    }
    if (action === "delete") {
      if (!fs.existsSync(check.resolved) || !fs.statSync(check.resolved).isFile()) {
        return { ok: false, error: `File '${check.relative}' not found.` };
      }
      fs.unlinkSync(check.resolved);
      return { ok: true, path: check.relative };
    }
    return { ok: false, error: `Unsupported action '${action}'.` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Workspace file operation failed.",
    };
  }
}
