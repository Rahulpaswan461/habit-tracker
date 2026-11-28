import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts } from '../../theme/tokens';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.violet,
        tabBarInactiveTintColor: colors.textFaint,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 62 + insets.bottom, paddingTop: 8 },
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 11 },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="today"
        options={{ title: 'Today', tabBarIcon: ({ color, size, focused }) => <MaterialCommunityIcons name={focused ? 'check-circle' : 'check-circle-outline'} color={color as string} size={size} /> }}
      />
      <Tabs.Screen
        name="habits"
        options={{ title: 'Habits', tabBarIcon: ({ color, size, focused }) => <MaterialCommunityIcons name={focused ? 'view-list' : 'view-list-outline'} color={color as string} size={size} /> }}
      />
      <Tabs.Screen
        name="analytics"
        options={{ title: 'Progress', tabBarIcon: ({ color, size, focused }) => <MaterialCommunityIcons name={focused ? 'chart-box' : 'chart-box-outline'} color={color as string} size={size} /> }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: 'Profile', tabBarIcon: ({ color, size, focused }) => <MaterialCommunityIcons name={focused ? 'account-circle' : 'account-circle-outline'} color={color as string} size={size} /> }}
      />
    </Tabs>
  );
}
