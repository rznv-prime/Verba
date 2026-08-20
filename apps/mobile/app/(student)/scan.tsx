import { useState } from 'react';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';

export default function ScanInvite() {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);

  if (!permission) return <View className="flex-1 bg-black" />;

  if (!permission.granted) {
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-white p-6">
        <Text className="text-center">Camera access is needed to scan a room's invite QR code.</Text>
        <Text className="font-medium text-blue-600" onPress={requestPermission}>
          Grant permission
        </Text>
      </View>
    );
  }

  return (
    <CameraView
      style={{ flex: 1 }}
      barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
      onBarcodeScanned={({ data }) => {
        if (scanned) return;
        setScanned(true);
        const inviteCode = data.replace('verba://join/', '');
        router.replace(`/join/${inviteCode}`);
      }}
    />
  );
}
