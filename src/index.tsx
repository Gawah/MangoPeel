import {
  definePlugin,
  staticClasses,
  PanelSection,
  ButtonItem,
  PanelSectionRow,
  Focusable,
} from "@decky/ui";
import { FC, useEffect, useState } from "react";
import { FaBorderStyle } from "react-icons/fa";
import { MangoIndex, ParamItem } from "./components";
import { LocalizationManager, localizeStrEnum } from "./i18n";
import { ParamGroup, PluginManager, Settings } from "./util";
import { Config } from "./util/config";
// import ParamGroupTabs from "./components/ParamGroupTabs";

interface TabPillProps {
  title: string;
  active: boolean;
  onSelect: () => void;
  key?: string | number;
}

// @decky/ui v5 types mark `children` as required on FocusableProps, which breaks JSX usage.
const FocusableAny = Focusable as any;

/**
 * Self-contained tab button. Steam's internal Tabs component is built for full width pages
 * and overflows the default (non full-screen) Quick Access Menu, so the plugin renders its
 * own compact pill tab bar that wraps inside the QAM width.
 */
const TabPill: FC<TabPillProps> = ({ title, active, onSelect }) => {
  return (
    <FocusableAny
      onActivate={onSelect}
      onClick={onSelect}
      style={{
        padding: "5px 11px",
        borderRadius: "16px",
        fontSize: "13px",
        fontWeight: 600,
        lineHeight: "17px",
        whiteSpace: "nowrap",
        background: active ? "#1a9fff" : "rgba(255, 255, 255, 0.12)",
        color: active ? "#ffffff" : "#c6cbd1",
        cursor: "pointer",
        userSelect: "none",
        boxShadow: active ? "0 0 0 1px rgba(255,255,255,0.25) inset" : "none",
      }}
    >
      {title}
    </FocusableAny>
  );
};

const Content: FC<{}> = ({ }) => {
  const getNewProps = () => {
    return Object.values(ParamGroup).map((groupName) => {
      var groupItem = Object.values(Config.paramList).filter((paramData) => {
        return paramData.group == groupName;
      });
      return { groupName, groupItem };
    }).filter(({ groupName, groupItem }) => {
      if (groupItem.length == 0)
        return false;
      return Settings.getGroupVisible(Settings.getSettingsIndex(), groupName);
    }).map(({ groupName, groupItem }) => {
      return {
        title: groupName,
        id: groupName,
        content: <div style={{ marginLeft: "-10px", marginRight: "-10px" }}>
          <PanelSection>
            {groupItem.map((paramData) => {
              return (
                // @ts-ignore
                <ParamItem key={paramData.name} paramData={paramData}></ParamItem>
              );
            })}
          </PanelSection>
        </div>
      };
    })
  }
  const [props, setprops] = useState<{ title: string, id: string, content: any }[]>(getNewProps());
  const [currentTabRoute, setCurrentTabRoute] = useState<string>(
    Settings.getCurrentTabRoute() || (props.length > 0 ? props[0].id : "")
  );

  const updateCurrentTabRoute = (route: string) => {
    setCurrentTabRoute(route);
    Settings.setCurrentTabRoute(route);
  };

  useEffect(() => {
    const updateProps = () => {
      setprops(getNewProps())
    }
    Object.values(ParamGroup).map((groupName) => {
      Settings.settingChangeEventBus.addEventListener(groupName, updateProps);
    })
    return () => {
      Object.values(ParamGroup).map((groupName) => {
        Settings.settingChangeEventBus.removeEventListener(groupName, updateProps);
      })
    };
  }, []);
  useEffect(() => {
    // When props change, ensure currentTabRoute is valid
    const savedRoute = Settings.getCurrentTabRoute();
    const isValidRoute = props.some(p => p.id === savedRoute);

    if (!isValidRoute && props.length > 0) {
      updateCurrentTabRoute(props[0].id);
    } else if (isValidRoute && savedRoute !== currentTabRoute) {
      setCurrentTabRoute(savedRoute);
    }
  }, [props]);

  const activeTab = props.find(p => p.id === currentTabRoute) ?? props[0];
  return (
    <>
      <PanelSection>
        <MangoIndex />
        <PanelSectionRow>
          <ButtonItem
            layout="below"
            onClick={() => {
              Settings.resetAllParamDefault();
            }}>
            {LocalizationManager.getString(localizeStrEnum.RESET_PARAM_DEFAULT)}
          </ButtonItem>
        </PanelSectionRow>
      </PanelSection>
      {props.length > 0 && (
        <div style={{ marginTop: "4px" }}>
          <FocusableAny
            flow-children="row"
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "6px",
              padding: "0 12px 10px 12px",
            }}
          >
            {props.map((p) => (
              <TabPill
                key={p.id}
                title={p.title}
                active={p.id === activeTab?.id}
                onSelect={() => updateCurrentTabRoute(p.id)}
              />
            ))}
          </FocusableAny>
          {activeTab?.content}
        </div>
      )}
    </>
  );
};

export default definePlugin(() => {
  PluginManager.register();
  return {
    title: <div className={staticClasses.Title}>MangoPeel</div>,
    content: <Content />,
    icon: <FaBorderStyle />,
    onDismount() {
      PluginManager.unregister();
    },
  };
});
