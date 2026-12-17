import { Backend} from "./backend";
import { LocalizationManager } from "../i18n/localization";
import { Settings } from "./settings";
import { Config } from "./config";
import { prefStore } from "./perfStore";



export class PluginManager{
  public static register = async()=>{
    await Config.init();
    await Backend.init();
    // Make sure Settings has usable defaults BEFORE any optional/slow work so the panel can
    // render safely even if something below fails or is still loading.
    Settings.initSettingsFromConfig();
    // perfStore discovery runs in the background; it must never block startup (Decky 4 / new
    // Steam UI no longer exposes Steam modules through webpack).
    prefStore.init();
    await Settings.init();
    await LocalizationManager.init();
    Backend.reloadConfig();
    Backend.applyConfigs(Settings.toMangoConfigs());
  }

  public static unregister = ()=>{
    Settings.unregister();
  }
}
