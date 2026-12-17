import * as repo from './profile.repo.js';
import type {
  CreateLearningGoalInput,
  UpdateLearningGoalInput,
  UpdateProfileInput,
  UpsertUserSkillInput,
} from './profile.schemas.js';

export interface ProfileContext {
  userId: string;
  email: string;
  fullName: string;
  careerObjective: string;
  weekdayHours: number;
  weekendHours: number;
  weeklyCapacityHours: number;
  otherObjectives: string[];
  preferredLocations: string[];
  githubUsername: string | null;
  notificationEmail: string | null;
  notificationWhatsapp: string | null;
  timezone: string;
  currentSkills: string[];
  learningSkills: string[];
  learningGoals: Array<{ id: string; title: string; category: string; priority: number; status: string }>;
}

export async function getFullProfileContext(): Promise<ProfileContext> {
  const profile = await repo.getPrimaryProfile();
  if (!profile) {
    throw new Error('No user profile found. Run database migrations and seed first.');
  }
  const [skills, goals] = await Promise.all([
    repo.getUserSkills(profile.id),
    repo.getLearningGoals(profile.id),
  ]);

  const weekdayHours = Number(profile.weekday_hours);
  const weekendHours = Number(profile.weekend_hours);

  return {
    userId: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    careerObjective: profile.career_objective,
    weekdayHours,
    weekendHours,
    weeklyCapacityHours: Number((weekdayHours * 5 + weekendHours * 2).toFixed(2)),
    otherObjectives: profile.other_objectives ?? [],
    preferredLocations: profile.preferred_locations ?? [],
    githubUsername: profile.github_username,
    notificationEmail: profile.notification_email,
    notificationWhatsapp: profile.notification_whatsapp,
    timezone: profile.timezone,
    currentSkills: skills.filter((s) => s.status === 'current').map((s) => s.name),
    learningSkills: skills.filter((s) => s.status !== 'current').map((s) => s.name),
    learningGoals: goals.map((g) => ({
      id: g.id,
      title: g.title,
      category: g.category,
      priority: g.priority,
      status: g.status,
    })),
  };
}

export async function getProfileDetails() {
  const profile = await repo.getPrimaryProfile();
  if (!profile) return null;
  const [skills, goals] = await Promise.all([
    repo.getUserSkills(profile.id),
    repo.getLearningGoals(profile.id),
  ]);
  return {
    profile: {
      ...profile,
      weekday_hours: Number(profile.weekday_hours),
      weekend_hours: Number(profile.weekend_hours),
    },
    skills,
    goals,
  };
}

export async function updateProfile(input: UpdateProfileInput) {
  const profile = await repo.getPrimaryProfile();
  if (!profile) throw new Error('Profile not found');
  return repo.updateProfileById(profile.id, input);
}

export async function addOrUpdateSkill(input: UpsertUserSkillInput) {
  const profile = await repo.getPrimaryProfile();
  if (!profile) throw new Error('Profile not found');
  return repo.upsertUserSkill(profile.id, input);
}

export async function removeSkill(skillId: string) {
  const profile = await repo.getPrimaryProfile();
  if (!profile) throw new Error('Profile not found');
  return repo.deleteUserSkill(profile.id, skillId);
}

export async function addLearningGoal(input: CreateLearningGoalInput) {
  const profile = await repo.getPrimaryProfile();
  if (!profile) throw new Error('Profile not found');
  return repo.createLearningGoal(profile.id, input);
}

export async function editLearningGoal(goalId: string, input: UpdateLearningGoalInput) {
  const profile = await repo.getPrimaryProfile();
  if (!profile) throw new Error('Profile not found');
  return repo.updateLearningGoal(profile.id, goalId, input);
}
