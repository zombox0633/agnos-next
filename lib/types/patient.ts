/** form ที่ server ถือ (payload shape: enum เป็นตัวเลข) */
export type SessionForm = Partial<PatientForm> & { phoneCountry?: string };

/** ใบหนึ่งใบใน Map ของ server — server, /patient และ /staff อ้างตัวเดียวกัน */
export type PatientSession = {
  id: string;
  form: SessionForm;
  status: PatientStatus;
  updatedAt: number;
};

export enum PatientStatus {
  DRAFT = 1, // คนไข้กำลังกรอก ยังไม่ส่ง
  OPEN = 2, // คนไข้กดส่งแล้ว เปิดใบงานรอ staff
  IN_PROGRESS = 3, // staff รับเรื่อง กำลังตรวจ
  CLOSED = 4, // ปิดงาน
}

export type PatientForm = {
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
  emergencyContactRelation?: RelationType;
  emergencyContactPhoneCountry?: string;
  emergencyContactPhone?: string | null;
  religion?: religionType;
  symptoms?: string | null;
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

export enum RelationType {
  FAMILY = 1,
  FRIEND = 2,
  WORK = 3,
  OTHER = 4,
}
export const RELATION_OPTIONS = [
  { value: RelationType.FAMILY, label: "Family" },
  { value: RelationType.FRIEND, label: "Friend" },
  { value: RelationType.WORK, label: "Work" },
  { value: RelationType.OTHER, label: "Other" },
];
