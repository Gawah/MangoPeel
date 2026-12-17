import { localizeMap, localizeStrEnum } from "./localizeMap";

export class LocalizationManager {
  private static language: keyof typeof localizeMap = "en";

  public static async init() {
    try {
      const locale = (window as any).LocalizationManager?.m_rgLocalesToUse?.[0];
      if (locale) {
        this.language = locale as keyof typeof localizeMap;
      }
    } catch (e) {
      console.debug("[MangoPeel] failed to detect Steam locale, falling back to en", e);
    }
    console.debug(`this.language=${this.language}`);
  }

  public static getString(defaultString: localizeStrEnum) {
    const str =
      (localizeMap[this.language]?.strings as any)?.[defaultString] ??
      (localizeMap["en"]?.strings as any)?.[defaultString] ??
      defaultString;
    return str;
  }
}

