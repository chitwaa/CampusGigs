/* Listing photos: the files live in assets/img. Each gig gets a photo by its title first, then by its category. */
const IMGS = {
  campus: 'assets/img/campus.jpg',
  gradneon: 'assets/img/gradneon.jpg',
  web: 'assets/img/web.jpg',
  lecture: 'assets/img/lecture.jpg',
  sketch: 'assets/img/sketch.jpg',
  study: 'assets/img/study.jpg',
  gradbw: 'assets/img/gradbw.jpg'
};
const GIG_IMG = {
  'Calculus II Exam Prep Sessions': 'lecture', 'Organic Chemistry Revision Group Leader': 'lecture',
  'Conversational French Practice Partner': 'study', 'Statistics Revision Tutor': 'study', 'Python Data Structures Homework Help': 'study',
  "Fix My Laptop That Won't Boot": 'study', 'Write My Essay, No Questions Asked': 'study',
  'Build a Portfolio Website': 'web', 'Excel Dashboard for Society Budget': 'web', 'Video Editing for Club Promo': 'web',
  'Registration Desk Helpers for Career Fair': 'campus', 'DJ and Sound Setup for Freshers Party': 'gradneon',
  'Event Photographer for Student Club Gala': 'gradneon', 'Ushers for Graduation Rehearsal': 'gradbw',
  'Logo for New Debate Society': 'sketch', 'Poster Design for Charity Fun Run': 'sketch',
  'Proofread 20-Page Dissertation Chapter': 'gradbw', 'CV and Cover Letter Review': 'gradneon'
};
const CAT_IMG = { 'Tutoring': 'lecture', 'Tech & Coding': 'web', 'Event Assistance': 'campus', 'Design & Media': 'sketch',
  'Manual Labor / Moving': 'campus', 'Delivery / Errands': 'campus', 'Writing & Proofreading': 'study' };
const gigImg = g => IMGS[GIG_IMG[g.title]] || IMGS[CAT_IMG[g.category]] || IMGS.campus;
