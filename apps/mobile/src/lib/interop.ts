import { cssInterop } from 'nativewind';
import Animated from 'react-native-reanimated';

// NativeWind only maps className on components it knows; Reanimated's Animated.View needs registering.
cssInterop(Animated.View, { className: 'style' });
