export type VehicleGroupChoice = { id: string; code: string; name: string; active: boolean };

export type VehicleCategoryRecord = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  groupId: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  group: VehicleGroupChoice;
};

export type VehicleCategoryPageData = {
  items: VehicleCategoryRecord[];
  groups: VehicleGroupChoice[];
  total: number;
  summary: { total: number; active: number; inactive: number; groups: number };
  page: number;
  pageSize: number;
  pageCount: number;
};

export type VehicleGroupRecord = VehicleGroupChoice & {
  description: string | null;
  categoryCount: number;
  createdAt: string;
  updatedAt: string;
};

export type VehicleGroupPageData = {
  items: VehicleGroupRecord[];
  total: number;
  summary: { total: number; active: number; inactive: number };
  page: number;
  pageSize: number;
  pageCount: number;
};
