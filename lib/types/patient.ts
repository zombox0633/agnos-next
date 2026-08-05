export type PatientSession = {
  id: string;
  form: Partial<PatientForm>;
  status: PatientStatus;
  updatedAt: number;
};

export enum PatientStatus {
  OPEN = 1, // เปิดใบงาน ยันกรอกเสร็จ
  SUBMITTED = 2, // คนไข้กดส่ง รอ staff
  IN_PROGRESS = 3, // staff รับเรื่อง กำลังตรวจ
  CLOSED = 4, // ปิดงาน
}

export type PatientForm = {
  id: string;
  phone: string;
  email: string;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  dateOfBirth: string;
  gender: genderType;
  address: string;
  preferredLanguage: preferredLanguageType;
  nationality: string;
  ethnicity: string;
  bloodGroup: bloodGroupType;
  emergencyContactName?: string | null;
  emergencyContactRelation?: string | null;
  religion?: religionType;
  symptoms?: string | null;
  createdAt: string;
  updatedAt: string;
};

export enum genderType {
  MALE = 1,
  FEMALE = 2,
  OTHER = 3,
}

export const GENDER_OPTIONS = [
  { value: genderType.MALE, label: "Male" },
  { value: genderType.FEMALE, label: "Female" },
  { value: genderType.OTHER, label: "Other" },
];

export enum preferredLanguageType {
  ENGLISH = 1,
  THAI = 2,
  CHINESE = 3,
  JAPANESE = 4,
  OTHER = 5,
}

export const LANGUAGE_OPTIONS = [
  { value: preferredLanguageType.ENGLISH, label: "English" },
  { value: preferredLanguageType.THAI, label: "Thai" },
  { value: preferredLanguageType.CHINESE, label: "Chinese" },
  { value: preferredLanguageType.JAPANESE, label: "Japanese" },
  { value: preferredLanguageType.OTHER, label: "Other" },
];

export enum bloodGroupType {
  A = 1,
  B = 2,
  AB = 3,
  O = 4,
}

export const BLOOD_GROUP_OPTIONS = [
  { value: bloodGroupType.A, label: "A" },
  { value: bloodGroupType.B, label: "B" },
  { value: bloodGroupType.AB, label: "AB" },
  { value: bloodGroupType.O, label: "O" },
];

export enum religionType {
  BUDDHIST = 1,
  CHRISTIAN = 2,
  MUSLIM = 3,
  HINDU = 4,
  OTHER = 5,
}

export const RELIGION_OPTIONS = [
  { value: religionType.BUDDHIST, label: "Buddhist" },
  { value: religionType.CHRISTIAN, label: "Christian" },
  { value: religionType.MUSLIM, label: "Muslim" },
  { value: religionType.HINDU, label: "Hindu" },
  { value: religionType.OTHER, label: "Other" },
];
