import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

/** True inside the Expo Go app (no custom native modules such as Health). */
export const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
export const isWeb = Platform.OS === 'web';
