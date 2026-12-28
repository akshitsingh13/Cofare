import { useEffect, useRef, useState } from "react";
import {
  Animated,
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

export type TabName = "create" | "rides" | "profile";

type Props = {
  activeTab: TabName;
  onSelectTab: (tab: TabName) => void;
};

const TABS: { id: TabName; label: string }[] = [
  { id: "create", label: "Create" },
  { id: "rides", label: "Rides" },
  { id: "profile", label: "Profile" },
];

const BAR_PADDING = 6;

export function BottomTabBar({ activeTab, onSelectTab }: Props) {
  const [barWidth, setBarWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;

  const tabWidth = barWidth > 0 ? (barWidth - BAR_PADDING * 2) / TABS.length : 0;

  useEffect(() => {
    if (tabWidth === 0) return;
    const activeIndex = TABS.findIndex((tab) => tab.id === activeTab);
    Animated.spring(translateX, {
      toValue: activeIndex * tabWidth,
      useNativeDriver: true,
      tension: 120,
      friction: 14,
    }).start();
  }, [activeTab, tabWidth, translateX]);

  function handleLayout(event: LayoutChangeEvent) {
    setBarWidth(event.nativeEvent.layout.width);
  }

  return (
    <View style={styles.bar} onLayout={handleLayout}>
      {tabWidth > 0 && (
        <Animated.View
          style={[
            styles.activePill,
            {
              width: tabWidth,
              transform: [{ translateX }],
            },
          ]}
        />
      )}

      {TABS.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <Pressable
            key={tab.id}
            style={styles.tab}
            onPress={() => onSelectTab(tab.id)}
          >
            <Text style={[styles.label, isActive && styles.labelActive]}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 20,
    flexDirection: "row",
    padding: BAR_PADDING,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    backgroundColor: "#ffffff",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 6,
  },
  activePill: {
    position: "absolute",
    top: BAR_PADDING,
    bottom: BAR_PADDING,
    left: BAR_PADDING,
    borderRadius: 18,
    backgroundColor: "#111827",
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontSize: 15,
    fontWeight: "500",
    color: "#6b7280",
  },
  labelActive: {
    color: "#ffffff",
    fontWeight: "700",
  },
});
