export type RecoverableDevice = {
  id: string;
  label: string;
  serialNumber: string | null;
  borderName: string;
};

export type RecoverableDevicesResponse = {
  items: RecoverableDevice[];
  requiresMfaSetup: boolean;
};

export type RecoverDeviceInput = {
  deviceId: string;
  password: string;
  totpCode: string;
};
