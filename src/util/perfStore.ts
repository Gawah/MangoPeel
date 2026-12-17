import { findModuleChild, findModuleExport, findVar, sleep } from "@decky/ui";
import { Backend } from "./backend";

type PerfStoreLike = {
    SetFPSLimit?: (limit: number) => void;
    SetPerfOverlayLevel?: (level: number) => void;
    msgSettingsGlobal?: { perf_overlay_level?: number };
};

const hasPerfApi = (v: any) =>
    v && v.prototype && (typeof v.prototype.SetFPSLimit === "function" || typeof v.prototype.SetPerfOverlayLevel === "function");

/**
 * Steam's new (Vite based) UI no longer exposes modules through webpack, so the old
 * `findModuleChild` scan can come back empty. Try every lookup strategy @decky/ui offers
 * before giving up.
 */
function findPerfStoreClass(): any {
    const strategies: (() => any)[] = [
        // Legacy: class exported as a module property (webpack or ESM module)
        () =>
            findModuleChild((m: any) => {
                if (typeof m !== "object" || m === null) return undefined;
                for (let prop in m) {
                    if (hasPerfApi(m[prop])) return m[prop];
                }
                return undefined;
            }),
        // Class exported directly
        () => findModuleExport((e: any) => hasPerfApi(e)),
        // Class living in a module scope (Vite bundles everything in one scope)
        () => findVar((v: any) => typeof v === "function" && hasPerfApi(v)),
    ];
    for (const strategy of strategies) {
        try {
            const found = strategy();
            if (found) return found;
        } catch (e) {
            console.debug("[MangoPeel] perfStore lookup strategy failed", e);
        }
    }
    return undefined;
}

export class prefStore {
    private static perfStore: PerfStoreLike | undefined;
    private static discoveryPromise: Promise<void> | null = null;
    /** Index reported by the python backend (parsed from mangoapp's config file). */
    private static backendIndex: number | undefined;
    private static lastKnownOverlayLevel: number | undefined = undefined;
    private static overlayLevelListeners: ((newValue: number) => void)[] = [];
    private static overlayLevelIntervalID: any = null;
    private static pollCount = 0;

    private static attach() {
        if (this.perfStore) return true;
        const perfStoreClass = findPerfStoreClass();
        if (!perfStoreClass) return false;
        try {
            // Old Steam UI exposes a singleton getter `Get()`, new one may be a plain singleton/class.
            this.perfStore =
                typeof perfStoreClass.Get === "function" ? perfStoreClass.Get() : perfStoreClass;
        } catch (e) {
            console.error("[MangoPeel] failed to get perfStore instance", e);
            this.perfStore = undefined;
        }
        return !!this.perfStore;
    }

    /**
     * Starts looking for Steam's perf store in the background. Never blocks plugin startup:
     * if the module cannot be found, the plugin falls back to the backend reported index.
     */
    public static init() {
        if (!this.discoveryPromise) {
            this.discoveryPromise = this.discover();
        }
        return this.discoveryPromise;
    }

    private static async discover() {
        // Backend index is the fallback while/if the Steam module is unavailable.
        this.refreshBackendIndex();
        for (let count = 0; count < 30; count++) {
            if (this.attach()) {
                console.debug("[MangoPeel] perfStore found");
                return;
            }
            await sleep(100);
        }
        console.warn("[MangoPeel] perfStore module not found, using backend index fallback");
    }

    private static async refreshBackendIndex() {
        try {
            const idx = await Backend.getSteamIndex();
            if (typeof idx === "number" && idx >= 0) {
                this.backendIndex = idx;
            }
        } catch (e) {
            console.debug("[MangoPeel] refreshBackendIndex failed", e);
        }
    }

    /** Lets callers update the fallback index when the Steam API is unavailable. */
    public static setFallbackIndex(index: number) {
        this.backendIndex = index;
        this.lastKnownOverlayLevel = index;
    }

    public static getPerfStore() {
        return this.perfStore;
    }

    public static getSteamIndex() {
        if (this.perfStore && this.perfStore.msgSettingsGlobal?.perf_overlay_level != undefined) {
            switch (this.perfStore.msgSettingsGlobal.perf_overlay_level) {
                case 0:
                    return 0;
                case 4:
                    return 1;
                case 1:
                    return 2;
                case 2:
                    return 3;
                case 3:
                    return 4;
                default:
                    return -1;
            }
        }
        // Fallback: index detected by the python backend from mangoapp's config file
        if (this.backendIndex != undefined && this.backendIndex >= 0) {
            return this.backendIndex;
        }
        return -1;
    }

    /** Returns true when Steam's overlay level was changed through Steam's own API. */
    public static setSteamIndex(index: number) {
        if (!this.perfStore || !this.perfStore.SetPerfOverlayLevel) {
            return false;
        }
        var target = 0;
        switch (index) {
            case 0:
                target = 0;
                break;
            case 1:
                target = 4;
                break;
            case 2:
                target = 1;
                break;
            case 3:
                target = 2;
                break;
            case 4:
                target = 3;
                break;
            default:
                return false;
        }
        try {
            this.perfStore.SetPerfOverlayLevel(target);
        } catch {
            return false;
        }
        return true;
    }

    public static async trySetSteamIndex(index: number, tryCount: number) {
        if (!this.perfStore || !this.perfStore.SetPerfOverlayLevel) {
            return false;
        }
        var result = false;
        var count = 0;
        while (!result && count < tryCount) {
            count++;
            if (!this.perfStore || !this.perfStore.SetPerfOverlayLevel) {
                result = false;
                await sleep(100);
                continue;
            }
            var target = 0;
            switch (index) {
                case 0:
                    target = 0;
                    break;
                case 1:
                    target = 4;
                    break;
                case 2:
                    target = 1;
                    break;
                case 3:
                    target = 2;
                    break;
                case 4:
                    target = 3;
                    break;
                default:
                    return false;
            }
            try {
                this.perfStore.SetPerfOverlayLevel(target);
                result = true;
                break;
            } catch {
                result = false;
                await sleep(100);
                continue;
            }
        }
        return result;
    }

    private static notifyOverlayLevel(currentLevel: number) {
        if (this.lastKnownOverlayLevel !== currentLevel) {
            this.overlayLevelListeners.forEach((listener) => {
                listener(currentLevel);
            });
            this.lastKnownOverlayLevel = currentLevel;
        }
    }

    // 注册监听函数
    public static registerOverlayLevelListener(callback: (newValue: number) => void) {
        this.overlayLevelListeners.push(callback);
        if (this.lastKnownOverlayLevel === undefined) {
            this.lastKnownOverlayLevel = this.getSteamIndex();
        }
        if (this.overlayLevelIntervalID !== null) {
            return;
        }
        this.overlayLevelIntervalID = setInterval(() => {
            if (!this.perfStore || this.perfStore.msgSettingsGlobal?.perf_overlay_level == undefined) {
                // Steam API unavailable: poll the backend (reads mangoapp's config file) once per second.
                this.pollCount++;
                if (this.pollCount % 5 === 0) {
                    Backend.getSteamIndex().then((nowIndex) => {
                        if (typeof nowIndex === "number" && nowIndex >= 0) {
                            this.backendIndex = nowIndex;
                            this.notifyOverlayLevel(nowIndex);
                        }
                    });
                }
                return;
            }
            this.notifyOverlayLevel(this.getSteamIndex());
        }, 200);
    }

    // 移除监听函数
    public static removeOverlayLevelListener(callback: (newValue: number) => void) {
        this.overlayLevelListeners = this.overlayLevelListeners.filter((listener) => listener !== callback);
        if (this.overlayLevelListeners.length === 0 && this.overlayLevelIntervalID) {
            clearInterval(this.overlayLevelIntervalID);
            this.overlayLevelIntervalID = null;
        }
    }
}
