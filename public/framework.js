// The framework: what is rated, the four bands, roles and management models.
// Edit wording here only. Shared by the site, the admin page and the server rules.

export const ITEMS = [
  { k: "content", dim: "Teaching-learning", el: "Academics", n: "Academic content", lo: "Subject based", hi: "Themes based" },
  { k: "pedagogy", dim: "Teaching-learning", el: "Academics", n: "Pedagogy", lo: "Content delivery", hi: "Experiential learning" },
  { k: "schedule", dim: "Teaching-learning", el: "Academics", n: "Academic schedule", lo: "Rigid", hi: "Highly flexible" },
  { k: "amethod", dim: "Teaching-learning", el: "Assessment", n: "Assessment methods", lo: "Common method", hi: "Customised to each student" },
  { k: "evaluators", dim: "Teaching-learning", el: "Assessment", n: "Evaluators", lo: "Teachers", hi: "Multiple" },
  { k: "aschedule", dim: "Teaching-learning", el: "Assessment", n: "Assessment schedule", lo: "Regular", hi: "Customised" },
  { k: "relation", dim: "Learning experiences", el: "", n: "Teacher-student relation", lo: "Fear based", hi: "Extremely friendly" },
  { k: "community", dim: "Learning experiences", el: "", n: "Community living", lo: "No instances", hi: "Extensive" },
  { k: "governance", dim: "Learning experiences", el: "", n: "Student governance", lo: "Very minimal", hi: "Significant influence" },
];

export const BANDS = ["Extreme conventional", "Mostly conventional", "Mostly alternative", "Extreme alternative"];
export const STEP_LABELS = ["Extreme conventional", "Hybrid", "Hybrid", "Extreme alternative"];

export const MGMT = [
  ["Formal", "Hierarchy, official structures and set procedures guide decisions."],
  ["Collegial", "Staff share power and reach decisions through discussion and consensus."],
  ["Political", "Decisions come out of bargaining between groups with different interests."],
  ["Subjective", "The focus is on how individuals see and make sense of the school."],
  ["Ambiguity", "Goals are unclear, participation shifts, decisions are loosely linked."],
  ["Cultural", "Shared values, beliefs and rituals shape how things are done."],
];

export const ROLES = ["Founder or administrator", "Facilitator or teacher", "Parent", "Student", "Other"];
export const ROLE_COLOURS = {
  "Founder or administrator": "#183d35",
  "Facilitator or teacher": "#2e6f8e",
  "Parent": "#9b4d96",
  "Student": "#c4472c",
  "Other": "#6b6b6b",
};

export const ROLE_INITIALS = { "Founder or administrator": "F", "Facilitator or teacher": "T", "Parent": "P", "Student": "S", "Other": "O" };

export const ORIGINS = [
  "Founded by the original philosopher",
  "Founded by followers of one philosophy",
  "Inspired by several philosophies",
  "Other or none",
];

export const LIMITS = {
  name: 120, place: 120, founded: 4, board: 80, email: 200,
  person: 40, roleOther: 60, note: 600,
  schools: 3000, ratings: 30000,
};

export const CITATION =
  "Jacob, E. (2019). Educational process, learning experience and management model [Doctoral dissertation, University of Kerala].";
