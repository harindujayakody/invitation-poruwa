import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { api } from './api';

export type Photo = { id: string; url: string | null };

// Lets the member pick one photo, shrinks it to 1080 px wide as a JPEG (which also drops location data), and uploads it.
// Resolves false when they cancel.
export async function pickAndUpload(): Promise<boolean> {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  if (picked.canceled) return false;
  const image = await ImageManipulator.manipulate(picked.assets[0].uri).resize({ width: 1080 }).renderAsync();
  const { uri } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  const form = new FormData();
  if (Platform.OS === 'web') form.append('file', await (await fetch(uri)).blob(), 'photo.jpg');
  // React Native's FormData takes a file reference instead of a Blob.
  else form.append('file', { uri, name: 'photo.jpg', type: 'image/jpeg' } as unknown as Blob);
  await api('/photos', { method: 'POST', form });
  return true;
}
