// Default programme, exercise library and injury profile.
// Dumbbell weights are the PAIR TOTAL (matches Hevy history: 2 x 32 kg = 64).
// Everything here is only the starting point: the app copies it into local
// state on first run, and all edits happen on that copy.

// Injury tags used on exercises:
//   overhead     arm raised above head height, pointing up/out
//   hang         hanging / arms overhead under load (pull-ups, knee raises)
//   abduction    arm raised out to the side towards shoulder height
//   seated-curl  seated knee flexion (seated leg curl)
//   ham-load     heavy hamstring lengthening (RDL, good morning)
//   neck-load    loads the neck/upper traps directly
export const EXERCISES = [
  // Main lifts
  { id: 'squat', name: 'Back squat', equip: 'barbell', pattern: 'squat', inc: 2.5, hevy: ['Squat (Barbell)'] },
  { id: 'bench', name: 'Bench press', equip: 'barbell', pattern: 'horizontal-press', inc: 2.5, hevy: ['Bench Press (Barbell)'] },
  { id: 'deadlift', name: 'Deadlift', equip: 'barbell', pattern: 'hinge', inc: 2.5, tags: ['ham-load'], hevy: ['Deadlift (Barbell)'] },
  { id: 'ohp', name: 'Overhead press (barbell)', equip: 'barbell', pattern: 'vertical-press', inc: 2.5, tags: ['overhead', 'neck-load'], hevy: ['Overhead Press (Barbell)'] },

  // Squat / single leg / quads
  { id: 'pause_squat', name: 'Pause squat', equip: 'barbell', pattern: 'squat', inc: 2.5 },
  { id: 'front_squat', name: 'Front squat', equip: 'barbell', pattern: 'squat', inc: 2.5 },
  { id: 'hack_squat', name: 'Hack squat', equip: 'machine', pattern: 'squat', inc: 5 },
  { id: 'goblet_squat', name: 'Goblet squat', equip: 'dumbbell', pattern: 'squat', inc: 4 },
  { id: 'leg_press', name: 'Leg press', equip: 'machine', pattern: 'squat', inc: 10, hevy: ['Leg Press (Machine)'] },
  { id: 'bss', name: 'Bulgarian split squat', equip: 'dumbbell', pattern: 'single-leg', inc: 4, perSide: true, hevy: ['Bulgarian Split Squat (Dumbbell)'] },
  { id: 'walking_lunge', name: 'Walking lunge', equip: 'dumbbell', pattern: 'single-leg', inc: 4, perSide: true },
  { id: 'step_up', name: 'Step-up', equip: 'dumbbell', pattern: 'single-leg', inc: 4, perSide: true },
  { id: 'leg_ext', name: 'Leg extension', equip: 'machine', pattern: 'quad-iso', inc: 5, hevy: ['Leg Extension (Machine)'] },

  // Hinge / hamstrings
  { id: 'rdl', name: 'Romanian deadlift', equip: 'barbell', pattern: 'hinge', inc: 2.5, tags: ['ham-load'], hevy: ['Romanian Deadlift (Barbell)'] },
  { id: 'db_rdl', name: 'Dumbbell RDL', equip: 'dumbbell', pattern: 'hinge', inc: 4, tags: ['ham-load'] },
  { id: 'hip_thrust', name: 'Hip thrust', equip: 'barbell', pattern: 'hinge', inc: 5 },
  { id: 'back_ext', name: 'Back extension (45°)', equip: 'bodyweight', pattern: 'hinge', inc: 2.5 },
  { id: 'seated_leg_curl', name: 'Seated leg curl', equip: 'machine', pattern: 'ham-curl', inc: 5, tags: ['seated-curl'], hevy: ['Seated Leg Curl (Machine)'] },
  { id: 'lying_leg_curl', name: 'Lying leg curl', equip: 'machine', pattern: 'ham-curl', inc: 5 },
  { id: 'nordic', name: 'Nordic curl (assisted)', equip: 'bodyweight', pattern: 'ham-curl', inc: 0, tags: ['ham-load'] },
  { id: 'hip_adduction', name: 'Hip adduction', equip: 'machine', pattern: 'adductor', inc: 5, hevy: ['Hip Adduction (Machine)'] },
  { id: 'hip_abduction', name: 'Hip abduction', equip: 'machine', pattern: 'abductor', inc: 5, hevy: ['Hip Abduction (Machine)'] },

  // Calves
  { id: 'calf_press', name: 'Calf press', equip: 'machine', pattern: 'calf', inc: 10, hevy: ['Calf Press (Machine)'] },
  { id: 'seated_calf', name: 'Seated calf raise', equip: 'machine', pattern: 'calf', inc: 5, hevy: ['Seated Calf Raise'] },
  { id: 'standing_calf', name: 'Standing calf raise', equip: 'machine', pattern: 'calf', inc: 5 },

  // Core
  { id: 'hkr', name: 'Hanging knee raise', equip: 'bodyweight', pattern: 'core', inc: 0, tags: ['hang'], hevy: ['Hanging Knee Raise'] },
  { id: 'hlr', name: 'Hanging leg raise', equip: 'bodyweight', pattern: 'core', inc: 0, tags: ['hang'], hevy: ['Hanging Leg Raise'] },
  { id: 'captain_chair', name: "Captain's chair knee raise", equip: 'bodyweight', pattern: 'core', inc: 0 },
  { id: 'reverse_crunch', name: 'Reverse crunch', equip: 'bodyweight', pattern: 'core', inc: 0 },
  { id: 'cable_crunch', name: 'Cable crunch', equip: 'cable', pattern: 'core', inc: 2.5 },
  { id: 'plank', name: 'Plank', equip: 'bodyweight', pattern: 'core', inc: 0, unit: 'sec', hevy: ['Plank'] },
  { id: 'dead_bug', name: 'Dead bug', equip: 'bodyweight', pattern: 'core', inc: 0 },
  { id: 'pallof', name: 'Pallof press', equip: 'cable', pattern: 'core', inc: 2.5, perSide: true },

  // Vertical pull
  { id: 'pullup', name: 'Pull-up', equip: 'bodyweight', pattern: 'vertical-pull', inc: 0, tags: ['hang'], hevy: ['Pull Up'] },
  { id: 'w_pullup', name: 'Weighted pull-up', equip: 'bodyweight', pattern: 'vertical-pull', inc: 2.5, added: true, tags: ['hang'], hevy: ['Pull Up (Weighted)'] },
  { id: 'neutral_pullup', name: 'Neutral-grip pull-up', equip: 'bodyweight', pattern: 'vertical-pull', inc: 2.5, added: true, tags: ['hang'] },
  { id: 'chinup', name: 'Chin-up', equip: 'bodyweight', pattern: 'vertical-pull', inc: 2.5, added: true, tags: ['hang'] },
  { id: 'lat_pd_neutral', name: 'Lat pulldown (neutral, close)', equip: 'cable', pattern: 'vertical-pull', inc: 5 },
  { id: 'sa_lat_pd', name: 'Single-arm lat pulldown', equip: 'cable', pattern: 'vertical-pull', inc: 2.5, perSide: true },

  // Horizontal pull
  { id: 'cs_db_row', name: 'Chest-supported DB row', equip: 'dumbbell', pattern: 'horizontal-pull', inc: 4, hevy: ['Chest Supported Incline Row (Dumbbell)'] },
  { id: 'bb_row', name: 'Barbell row', equip: 'barbell', pattern: 'horizontal-pull', inc: 2.5, hevy: ['Bent Over Row (Barbell)'] },
  { id: 'seated_cable_row', name: 'Seated cable row', equip: 'cable', pattern: 'horizontal-pull', inc: 5 },
  { id: 'sa_db_row', name: 'Single-arm DB row', equip: 'dumbbell', pattern: 'horizontal-pull', inc: 2, perSide: true },
  { id: 'machine_row', name: 'Chest-supported machine row', equip: 'machine', pattern: 'horizontal-pull', inc: 5 },

  // Horizontal / incline press
  { id: 'cgbp', name: 'Close-grip bench press', equip: 'barbell', pattern: 'horizontal-press', inc: 2.5 },
  { id: 'db_bench', name: 'DB bench press', equip: 'dumbbell', pattern: 'horizontal-press', inc: 4 },
  { id: 'floor_press', name: 'Floor press', equip: 'barbell', pattern: 'horizontal-press', inc: 2.5 },
  { id: 'pushup', name: 'Push-up', equip: 'bodyweight', pattern: 'horizontal-press', inc: 0 },
  { id: 'decline_pushup', name: 'Decline push-up', equip: 'bodyweight', pattern: 'horizontal-press', inc: 0, hevy: ['Decline Push Up'] },
  { id: 'incline_db', name: 'Incline DB bench press', equip: 'dumbbell', pattern: 'incline-press', inc: 4, hevy: ['Incline Bench Press (Dumbbell)'] },
  { id: 'low_incline_db', name: 'Low-incline DB press (15°)', equip: 'dumbbell', pattern: 'incline-press', inc: 4 },
  { id: 'incline_machine', name: 'Incline machine press', equip: 'machine', pattern: 'incline-press', inc: 5 },
  { id: 'landmine', name: 'Single-arm landmine press', equip: 'barbell', pattern: 'vertical-press', inc: 2.5, perSide: true, hevy: ['Single Arm Landmine Press (Barbell)'] },
  { id: 'db_ohp', name: 'Seated DB shoulder press', equip: 'dumbbell', pattern: 'vertical-press', inc: 4, tags: ['overhead'] },

  // Delts
  { id: 'lat_raise', name: 'DB lateral raise', equip: 'dumbbell', pattern: 'lateral-delt', inc: 4, tags: ['abduction'], hevy: ['Lateral Raise (Dumbbell)'] },
  { id: 'cable_lat_raise', name: 'Cable lateral raise (single arm)', equip: 'cable', pattern: 'lateral-delt', inc: 2.5, perSide: true, tags: ['abduction'], hevy: ['Single Arm Lateral Raise (Cable)'] },
  { id: 'lean_lat_raise', name: 'Lean-away lateral raise (to 60°)', equip: 'dumbbell', pattern: 'lateral-delt', inc: 2, perSide: true },
  { id: 'rear_delt_fly', name: 'Rear delt fly', equip: 'dumbbell', pattern: 'rear-delt', inc: 4 },
  { id: 'face_pull', name: 'Face pull', equip: 'cable', pattern: 'rear-delt', inc: 2.5 },

  // Arms / chest iso
  { id: 'pushdown', name: 'Triceps pushdown', equip: 'cable', pattern: 'triceps', inc: 1.25, hevy: ['Triceps Pushdown'] },
  { id: 'cable_tri_ext', name: 'Cable triceps extension', equip: 'cable', pattern: 'triceps', inc: 1.25, hevy: ['Triceps Extension (Cable)'] },
  { id: 'oh_tri_ext', name: 'Overhead cable triceps extension', equip: 'cable', pattern: 'triceps', inc: 1.25, tags: ['overhead'] },
  { id: 'skullcrusher', name: 'EZ-bar skullcrusher', equip: 'barbell', pattern: 'triceps', inc: 2.5 },
  { id: 'db_fly', name: 'DB chest fly', equip: 'dumbbell', pattern: 'chest-iso', inc: 4, hevy: ['Chest Fly (Dumbbell)'] },
  { id: 'cable_fly', name: 'Cable fly (low to mid)', equip: 'cable', pattern: 'chest-iso', inc: 2.5 },
  { id: 'pec_deck', name: 'Pec deck', equip: 'machine', pattern: 'chest-iso', inc: 5 },
  { id: 'hammer', name: 'Hammer curl', equip: 'dumbbell', pattern: 'biceps', inc: 4, hevy: ['Hammer Curl (Dumbbell)'] },
  { id: 'db_curl', name: 'DB curl', equip: 'dumbbell', pattern: 'biceps', inc: 4 },
  { id: 'cable_curl', name: 'Cable curl', equip: 'cable', pattern: 'biceps', inc: 2.5 },
  { id: 'shrug', name: 'DB shrug', equip: 'dumbbell', pattern: 'traps', inc: 4, tags: ['neck-load'], hevy: ['Shrug (Dumbbell)'] },
  { id: 'wrist_curl', name: 'Behind-the-back wrist curl', equip: 'barbell', pattern: 'forearm', inc: 2.5, hevy: ['Behind the Back Wrist Curl (Barbell)'] },

  // Rehab / prehab
  { id: 'cable_er', name: 'Cable external rotation', equip: 'cable', pattern: 'rehab-shoulder', inc: 1.25, perSide: true, hevy: ['Cable External Rotation'] },
  { id: 'cable_ir', name: 'Cable internal rotation', equip: 'cable', pattern: 'rehab-shoulder', inc: 1.25, perSide: true, hevy: ['Cable Internal Rotation'] },
  { id: 'sl_er', name: 'Side-lying DB external rotation', equip: 'dumbbell', pattern: 'rehab-shoulder', inc: 1, perSide: true },
  { id: 'band_pull_apart', name: 'Band pull-apart', equip: 'bodyweight', pattern: 'rehab-shoulder', inc: 0 },
  { id: 'scap_pushup', name: 'Scapular push-up', equip: 'bodyweight', pattern: 'rehab-shoulder', inc: 0 },
  { id: 'chin_tuck', name: 'Chin tuck', equip: 'bodyweight', pattern: 'rehab-neck', inc: 0 },
  { id: 'neck_curl', name: 'Lying neck curl (light)', equip: 'dumbbell', pattern: 'rehab-neck', inc: 1.25, tags: ['neck-load'], hevy: ['Lying Neck Curls (Weighted)'] },
  { id: 'neck_iso', name: 'Neck isometric holds', equip: 'bodyweight', pattern: 'rehab-neck', inc: 0, unit: 'sec' },
  { id: 'ham_bridge_iso', name: 'Isometric hamstring bridge hold', equip: 'bodyweight', pattern: 'rehab-leg', inc: 0, unit: 'sec', perSide: true },
  { id: 'copenhagen', name: 'Copenhagen plank (short lever)', equip: 'bodyweight', pattern: 'rehab-leg', inc: 0, unit: 'sec', perSide: true },
  { id: 'sl_glute_bridge', name: 'Single-leg glute bridge', equip: 'bodyweight', pattern: 'rehab-leg', inc: 0, perSide: true },
];

// kind: main = 5/3/1 work sets, fsl = first-set-last, acc = accessory, rehab
// group: items sharing a letter are run as a superset
let n = 0;
const it = (ex, kind, sets, lo, hi, weight, extra = {}) => ({ uid: `p${++n}`, ex, kind, sets, reps: [lo, hi], weight, ...extra });

export const PLAN = {
  days: [
    {
      id: 'lowerA', name: 'Lower A', focus: 'Squat 5/3/1', items: [
        it('squat', 'main', 3, 0, 0, null, { lift: 'squat' }),
        it('squat', 'fsl', 3, 5, 5, null, { lift: 'squat' }),
        it('rdl', 'acc', 3, 8, 8, 80),
        it('bss', 'acc', 3, 8, 8, 40),
        it('calf_press', 'acc', 3, 12, 15, 120, { group: 'A' }),
        it('hkr', 'acc', 3, 12, 15, 0, { group: 'A' }),
      ],
    },
    {
      id: 'upperA', name: 'Upper A', focus: 'Bench 5/3/1', items: [
        it('bench', 'main', 3, 0, 0, null, { lift: 'bench' }),
        it('bench', 'fsl', 3, 5, 5, null, { lift: 'bench' }),
        it('w_pullup', 'acc', 4, 5, 8, 10),
        it('cs_db_row', 'acc', 3, 8, 12, 40, { group: 'A' }),
        it('incline_db', 'acc', 3, 8, 10, 64, { group: 'A' }),
        it('lat_raise', 'acc', 3, 12, 20, 20, { group: 'B' }),
        it('pushdown', 'acc', 3, 10, 15, 15, { group: 'B' }),
      ],
    },
    {
      id: 'lowerB', name: 'Lower B', focus: 'Deadlift 5/3/1', items: [
        it('deadlift', 'main', 3, 0, 0, null, { lift: 'deadlift' }),
        it('deadlift', 'fsl', 3, 5, 5, null, { lift: 'deadlift' }),
        it('pause_squat', 'acc', 3, 5, 5, 70),
        it('leg_press', 'acc', 3, 10, 12, 160),
        it('leg_ext', 'acc', 3, 10, 15, 50, { group: 'A' }),
        it('calf_press', 'acc', 3, 12, 15, 120, { group: 'A' }),
        it('plank', 'acc', 3, 60, 60, 0),
      ],
    },
    {
      id: 'upperB', name: 'Upper B', focus: 'Close-grip bench', items: [
        it('cgbp', 'acc', 4, 6, 6, 70),
        it('pullup', 'acc', 4, 8, 10, 0),
        it('cs_db_row', 'acc', 3, 10, 12, 40),
        it('db_fly', 'acc', 3, 12, 15, 24, { group: 'A' }),
        it('hammer', 'acc', 3, 10, 12, 40, { group: 'A' }),
      ],
    },
  ],
};

// Rehab items are appended to the listed days while the injury is active.
export const INJURIES = [
  {
    id: 'rc_right', name: 'Right rotator cuff', active: true,
    notes: 'Aggravated by lifting the arm above head height, pointing up and slightly out. Keep pressing below that line; lateral raises stop at shoulder height.',
    avoid: ['overhead'], caution: ['hang', 'abduction'],
    rehab: [
      { ex: 'cable_er', sets: 2, reps: [15, 20], weight: 7.5, days: ['upperA', 'upperB'] },
      { ex: 'cable_ir', sets: 2, reps: [15, 20], weight: 7.5, days: ['upperA', 'upperB'] },
      { ex: 'band_pull_apart', sets: 2, reps: [15, 20], weight: 0, days: ['upperA', 'upperB'] },
    ],
  },
  {
    id: 'leg_upper_left', name: 'Upper-left leg', active: true,
    notes: 'Discomfort from seated leg curls. Avoid seated knee flexion under load; keep hamstring work controlled.',
    avoid: ['seated-curl'], caution: ['ham-load'],
    rehab: [
      { ex: 'ham_bridge_iso', sets: 2, reps: [30, 30], weight: 0, days: ['lowerA', 'lowerB'] },
      { ex: 'copenhagen', sets: 2, reps: [20, 20], weight: 0, days: ['lowerA', 'lowerB'] },
    ],
  },
  {
    id: 'neck', name: 'Neck', active: true,
    notes: 'Still vulnerable. Neck work and overhead pressing are OK only with low weight and low volume (≤2 sets, ≤12 reps). No barbell overhead pressing.',
    avoid: [], caution: ['neck-load', 'overhead'], maxSets: 2, maxReps: 12,
    rehab: [
      { ex: 'chin_tuck', sets: 2, reps: [10, 10], weight: 0, days: ['upperB'] },
    ],
  },
];

export const DEFAULT_TMS = { bench: 94.5, squat: 121.5, deadlift: 155 };
export const TM_INCREMENT = { bench: 2.5, squat: 5, deadlift: 5 };
export const LIFT_EX = { bench: 'bench', squat: 'squat', deadlift: 'deadlift' };

export const WEEKS = {
  1: [[0.65, 5], [0.75, 5], [0.85, 5]],
  2: [[0.70, 3], [0.80, 3], [0.90, 3]],
  3: [[0.75, 5], [0.85, 3], [0.95, 1]],
  4: [[0.40, 5], [0.50, 5], [0.60, 5]],
};

// Hevy routine titles that match the current programme's days.
export const HEVY_DAY_TITLES = {
  'Day 1 - Lower A': 'lowerA',
  'Day 2 - Upper A': 'upperA',
  'Day 3 - Lower B': 'lowerB',
  'Day 4 - Upper B': 'upperB',
};
