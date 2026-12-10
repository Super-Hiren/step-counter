import { Capacitor, registerPlugin } from '@capacitor/core';

export const StepCounter = registerPlugin('StepCounter');

export const isNativeAndroid = () =>
  Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
