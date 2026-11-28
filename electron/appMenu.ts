import { BrowserWindow, Menu, type MenuItemConstructorOptions } from "electron";
import type { AppMenuCommand, StoredProjectSummary } from "./ipcTypes";
import type { ProjectLibrary } from "./projectLibrary";

/** How many Projects File > Open Recent shows (the home screen lists more). */
const MENU_RECENT = 10;

/**
 * Owns the native application menu: File (New Project, Open, Open Recent,
 * Save, Save As), View (with Reload routed through the renderer), plus the
 * standard Edit/Window menus. Menu picks are
 * forwarded to the renderer as `AppMenuCommand`s — the renderer decides what
 * they mean (e.g. confirming before discarding unsaved changes), the menu
 * only asks.
 */
export class AppMenu {
  constructor(
    private readonly library: ProjectLibrary,
    /** View > Reload / Force Reload: the main process decides whether the renderer must be asked first. */
    private readonly reload: (win: BrowserWindow, ignoreCache: boolean) => void
  ) {}

  async rebuild(): Promise<void> {
    const recent = (await this.library.listRecent()).slice(0, MENU_RECENT);
    Menu.setApplicationMenu(Menu.buildFromTemplate(this.template(recent)));
  }

  private reloadFocused(ignoreCache: boolean): void {
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
    if (win) this.reload(win, ignoreCache);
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
                // The path tells apart Projects that share a name.
                sublabel: p.path,
                toolTip: p.path,
                click: () => this.send({ type: "open-project", path: p.path }),
              })
            ),
            { type: "separator" },
            {
              label: "Clear Recently Opened",
              click: () => void this.library.clearRecent(),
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
          {
            label: "&Open…",
            accelerator: "CmdOrCtrl+O",
            click: () => this.send({ type: "open" }),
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
      {
        label: "&View",
        submenu: [
          // Reload and Force Reload are the app's own rather than Electron's
          // roles, so they can ask about unsaved changes (with a chance to
          // Save) before the page — and the open Project with it — goes.
          {
            label: "&Reload",
            accelerator: "CmdOrCtrl+R",
            click: () => this.reloadFocused(false),
          },
          {
            label: "&Force Reload",
            accelerator: "CmdOrCtrl+Shift+R",
            click: () => this.reloadFocused(true),
          },
          { role: "toggleDevTools" },
          { type: "separator" },
          { role: "resetZoom" },
          { role: "zoomIn" },
          { role: "zoomOut" },
          { type: "separator" },
          { role: "togglefullscreen" },
        ],
      },
      { role: "windowMenu" },
    ];
  }
}
