export interface NigerianStateSeed {
  name: string;
  slug: string;
  code: string;
  zone:
    | 'North Central'
    | 'North East'
    | 'North West'
    | 'South East'
    | 'South South'
    | 'South West';
}

export const NIGERIAN_STATES: readonly NigerianStateSeed[] = [
  { name: 'Abia', slug: 'abia', code: 'AB', zone: 'South East' },
  { name: 'Adamawa', slug: 'adamawa', code: 'AD', zone: 'North East' },
  { name: 'Akwa Ibom', slug: 'akwa-ibom', code: 'AK', zone: 'South South' },
  { name: 'Anambra', slug: 'anambra', code: 'AN', zone: 'South East' },
  { name: 'Bauchi', slug: 'bauchi', code: 'BA', zone: 'North East' },
  { name: 'Bayelsa', slug: 'bayelsa', code: 'BY', zone: 'South South' },
  { name: 'Benue', slug: 'benue', code: 'BE', zone: 'North Central' },
  { name: 'Borno', slug: 'borno', code: 'BO', zone: 'North East' },
  { name: 'Cross River', slug: 'cross-river', code: 'CR', zone: 'South South' },
  { name: 'Delta', slug: 'delta', code: 'DE', zone: 'South South' },
  { name: 'Ebonyi', slug: 'ebonyi', code: 'EB', zone: 'South East' },
  { name: 'Edo', slug: 'edo', code: 'ED', zone: 'South South' },
  { name: 'Ekiti', slug: 'ekiti', code: 'EK', zone: 'South West' },
  { name: 'Enugu', slug: 'enugu', code: 'EN', zone: 'South East' },
  { name: 'FCT Abuja', slug: 'fct-abuja', code: 'FC', zone: 'North Central' },
  { name: 'Gombe', slug: 'gombe', code: 'GO', zone: 'North East' },
  { name: 'Imo', slug: 'imo', code: 'IM', zone: 'South East' },
  { name: 'Jigawa', slug: 'jigawa', code: 'JI', zone: 'North West' },
  { name: 'Kaduna', slug: 'kaduna', code: 'KD', zone: 'North West' },
  { name: 'Kano', slug: 'kano', code: 'KN', zone: 'North West' },
  { name: 'Katsina', slug: 'katsina', code: 'KT', zone: 'North West' },
  { name: 'Kebbi', slug: 'kebbi', code: 'KE', zone: 'North West' },
  { name: 'Kogi', slug: 'kogi', code: 'KO', zone: 'North Central' },
  { name: 'Kwara', slug: 'kwara', code: 'KW', zone: 'North Central' },
  { name: 'Lagos', slug: 'lagos', code: 'LA', zone: 'South West' },
  { name: 'Nasarawa', slug: 'nasarawa', code: 'NA', zone: 'North Central' },
  { name: 'Niger', slug: 'niger', code: 'NI', zone: 'North Central' },
  { name: 'Ogun', slug: 'ogun', code: 'OG', zone: 'South West' },
  { name: 'Ondo', slug: 'ondo', code: 'ON', zone: 'South West' },
  { name: 'Osun', slug: 'osun', code: 'OS', zone: 'South West' },
  { name: 'Oyo', slug: 'oyo', code: 'OY', zone: 'South West' },
  { name: 'Plateau', slug: 'plateau', code: 'PL', zone: 'North Central' },
  { name: 'Rivers', slug: 'rivers', code: 'RI', zone: 'South South' },
  { name: 'Sokoto', slug: 'sokoto', code: 'SO', zone: 'North West' },
  { name: 'Taraba', slug: 'taraba', code: 'TA', zone: 'North East' },
  { name: 'Yobe', slug: 'yobe', code: 'YO', zone: 'North East' },
  { name: 'Zamfara', slug: 'zamfara', code: 'ZA', zone: 'North West' },
] as const;
