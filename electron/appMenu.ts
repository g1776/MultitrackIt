import { app, BrowserWindow, Menu, type MenuItemConstructorOptions } from "electron";
import path from "node:path";
import fs from "node:fs/promises";
import type { AppMenuCommand, StoredProjectSummary } from "./ipcTypes";

/** How many Projects File > Open Recent remembers. */
const MAX_RECENT = 10;

interface RecentEntry {
  id: string;
  openedAt: number;
}

function recentFile(): string {
  return path.join(app.getPath("userData"), "recent.json");
}

async function readRecent(): Promise<RecentEntry[]> {
  try {
    const parsed: unknown = JSON.parse(await fs.readFile(recentFile(), "utf-8"));
    return Array.isArray(parsed)
      ? parsed.filter((e): e is RecentEntry => typeof e?.id === "string" && typeof e?.openedAt === "number")
      : [];
  } catch {
    return [];
  }
}

async function writeRecent(entries: RecentEntry[]): Promise<void> {
  await fs.mkdir(path.dirname(recentFile()), { recursive: true });
  await fs.writeFile(recentFile(), JSON.stringify(entries), "utf-8");
}

/** Moves (or adds) a Project to the top of the recent list, most recent first. */
export function withRecentProject(entries: RecentEntry[], id: string, now: number): RecentEntry[] {
  return [{ id, openedAt: now }, ...entries.filter((e) => e.id !== id)].slice(0, MAX_RECENT);
}

/**
 * Owns the native application menu: File (New Project, Open Recent, Save, Save As)
 * plus the standard Edit/View/Window menus. Menu picks are forwarded to the
 * renderer as `AppMenuCommand`s — the renderer decides what they mean (e.g.
 * confirming before discarding unsaved changes), the menu only asks.
 */
export class AppMenu {
  constructor(private readonly listProjects: () => Promise<StoredProjectSummary[]>) {}

  /** Records a Project as just opened or saved, then rebuilds the menu. */
  async noteProjectUsed(id: string): Promise<void> {
    await writeRecent(withRecentProject(await readRecent(), id, Date.now()));
    await this.rebuild();
  }

  async rebuild(): Promise<void> {
    const [recent, projects] = await Promise.all([readRecent(), this.listProjects()]);
    const byId = new Map(projects.map((p) => [p.id, p]));
    // Projects deleted from disk since they were opened simply drop out.
    const recentProjects = recent.flatMap((e) => {
      const project = byId.get(e.id);
      return project ? [project] : [];
    });
    Menu.setApplicationMenu(Menu.buildFromTemplate(this.template(recentProjects)));
  }

  private send(command: AppMenuCommand): void {
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
    win?.webContents.send("app-menu:command", command);
  }

  private template(recentProjects: StoredProjectSummary[]): MenuItemConstructorOptions[] {
    const isMac = process.platform === "darwin";
    const openRecent: MenuItemConstructorOptions[] =
      recentProjects.length === 0
        ? [{ label: "No recent Projects", enabled: false }]
        : [
            ...recentProjects.map(
              (p, i): MenuItemConstructorOptions => ({
                label: `${i < 9 ? `&${i + 1} ` : ""}${p.name.replace(/&/g, "&&")}`,
                click: () => this.send({ type: "open-project", id: p.id }),
              })
            ),
            { type: "separator" },
            {
              label: "Clear Recently Opened",
              click: async () => {
                await writeRecent([]);
                await this.rebuild();
              },
            },
          ];

    return [
      ...(isMac ? [{ role: "appMenu" } as MenuItemConstructorOptions] : []),
      {
        label: "&File",
        submenu: [
          {
            label: "&New Project",
            accelerator: "CmdOrCtrl+N",
            click: () => this.send({ type: "new-project" }),
          },
          { label: "Open &Recent", submenu: openRecent },
          { type: "separator" },
          {
            label: "&Save",
            accelerator: "CmdOrCtrl+S",
            click: () => this.send({ type: "save" }),
          },
          {
            label: "Save &As…",
            accelerator: "CmdOrCtrl+Shift+S",
            click: () => this.send({ type: "save-as" }),
          },
          { type: "separator" },
          isMac ? { role: "close" } : { role: "quit" },
        ],
      },
      { role: "editMenu" },
      { role: "viewMenu" },
      { role: "windowMenu" },
    ];
  }
}
