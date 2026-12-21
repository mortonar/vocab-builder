import { Tabs } from 'expo-router';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

/**
 * Emoji ignore the tab bar's active/inactive tint colors, so on their own every
 * icon looks the same whichever tab is selected. The selected tab instead gets a
 * pill-shaped highlight behind its icon, and the other icons are dimmed.
 */
function TabIcon({ symbol, focused }: { symbol: string; focused: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.iconPill,
        focused && { backgroundColor: theme.backgroundSelected },
      ]}
    >
      <Text style={[styles.iconText, !focused && styles.iconTextInactive]}>{symbol}</Text>
    </View>
  );
}

export default function TabsLayout() {
  const theme = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        // The search bars sit at the bottom of their screens; hiding the tab bar
        // while typing lets them rest directly on top of the keyboard.
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: theme.text,
        tabBarInactiveTintColor: theme.textSecondary,
        tabBarStyle: { backgroundColor: theme.background },
        tabBarIconStyle: styles.iconSlot,
        tabBarLabelStyle: styles.label,
        headerStyle: { backgroundColor: theme.background },
        headerTitleStyle: { color: theme.text },
        headerShadowVisible: Platform.OS !== 'web',
      }}
    >
      <Tabs.Screen
        name="words"
        options={{
          title: 'My Words',
          tabBarIcon: ({ focused }) => <TabIcon symbol="📖" focused={focused} />,
        }}
      />
      {/* Dictionary is the index route, so it is the tab the app opens on. */}
      <Tabs.Screen
        name="index"
        options={{
          title: 'Dictionary',
          tabBarIcon: ({ focused }) => <TabIcon symbol="🔍" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="quiz"
        options={{
          title: 'Quiz',
          tabBarIcon: ({ focused }) => <TabIcon symbol="❓" focused={focused} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  // Wide enough for the pill so the default icon slot doesn't clip it.
  iconSlot: {
    width: 56,
    height: 30,
  },
  iconPill: {
    width: 56,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: {
    fontSize: 20,
  },
  iconTextInactive: {
    opacity: 0.45,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
});
