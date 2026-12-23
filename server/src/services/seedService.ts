import { Subject } from '../models/Subject.js';
import { SystemSettings } from '../models/SystemSettings.js';

const DEFAULT_SUBJECTS = [
  { name: 'General Medicine', slug: 'general-medicine', icon: 'Stethoscope', color: '#3B82F6', order: 1 },
  { name: 'Cardiology', slug: 'cardiology', icon: 'HeartPulse', color: '#EF4444', order: 2 },
  { name: 'Neurology', slug: 'neurology', icon: 'Brain', color: '#8B5CF6', order: 3 },
  { name: 'Gastroenterology', slug: 'gastroenterology', icon: 'Activity', color: '#F59E0B', order: 4 },
  { name: 'Nephrology', slug: 'nephrology', icon: 'Droplets', color: '#06B6D4', order: 5 },
  { name: 'Pulmonology', slug: 'pulmonology', icon: 'Wind', color: '#10B981', order: 6 },
  { name: 'Endocrinology', slug: 'endocrinology', icon: 'FlaskConical', color: '#EC4899', order: 7 },
  { name: 'Hematology', slug: 'hematology', icon: 'Microscope', color: '#DC2626', order: 8 },
  { name: 'Radiology', slug: 'radiology', icon: 'ScanLine', color: '#6366F1', order: 9 },
  { name: 'Pathology', slug: 'pathology', icon: 'Dna', color: '#14B8A6', order: 10 },
  { name: 'Pharmacology', slug: 'pharmacology', icon: 'Pill', color: '#0EA5E9', order: 11 },
  { name: 'Clinical Case Discussions', slug: 'clinical-case-discussions', icon: 'ClipboardList', color: '#F97316', order: 12 },
  { name: 'Previous Year Questions', slug: 'previous-year-questions', icon: 'FileQuestion', color: '#A855F7', order: 13 },
  { name: 'Revision Notes', slug: 'revision-notes', icon: 'BookOpenCheck', color: '#22C55E', order: 14 },
];

export async function ensureSeedDefaults(): Promise<void> {
  const existingSettings = await SystemSettings.findOne({ singletonKey: 'global' });
  if (!existingSettings) {
    await SystemSettings.create({ singletonKey: 'global' });
  }

  const subjectCount = await Subject.countDocuments();
  if (subjectCount === 0) {
    await Subject.insertMany(
      DEFAULT_SUBJECTS.map((s) => ({
        ...s,
        description: `MD Postgraduate study materials and resources for ${s.name}.`,
        isActive: true,
        isPublicToAllAuthorized: true,
      }))
    );
  }
}
