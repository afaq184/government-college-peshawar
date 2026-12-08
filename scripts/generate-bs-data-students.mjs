/**
 * public/student/BS/BS_DATA
 * - Max: 1st year. Enrollment type comes from the sheet (Morning / Self-Finance).
 * - English 3rd semester: session 2025-2029
 * - Botany 3rd semester: session 2025-2029
 * - Economics: 7th semester session 2023-2027, 5th semester session 2024-2028
 *
 * Writes src/data/bsDataStudents.ts and public/student/BS/BS_DATA/URLS-bs-data.txt
 */
import XLSX from 'xlsx';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import CryptoJS from 'crypto-js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SECRET = process.env.VITE_STUDENT_URL_SECRET || 'GCP-STUDENT-PORTAL-AES-2026-KP';

function slugify(name, roll) {
  return `${name}-${roll}`
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function esc(value) {
  return String(value ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function encrypt(slug) {
  const key = CryptoJS.SHA256(SECRET);
  const iv = CryptoJS.lib.WordArray.create(CryptoJS.SHA256(`${SECRET}:iv`).words.slice(0, 4), 16);
  const encrypted = CryptoJS.AES.encrypt(slug, key, {
    iv,
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  });
  return encrypted.ciphertext
    .toString(CryptoJS.enc.Base64)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function blood(raw) {
  const s = String(raw || '').trim();
  if (!s || /^(nil|not known|n\/a|none|--|-)$/i.test(s)) return '';
  const key = s.toLowerCase().replace(/\s+/g, ' ');
  const map = {
    'o negative': 'O-',
    'o-': 'O-',
    'o -ve': 'O-',
    'o-ve': 'O-',
    'o positive': 'O+',
    'o+': 'O+',
    'b positive': 'B+',
    'b+': 'B+',
    'b negative': 'B-',
    'b-': 'B-',
    'a positive': 'A+',
    'a+': 'A+',
    'a negative': 'A-',
    'a-': 'A-',
    'ab positive': 'AB+',
    'ab+': 'AB+',
    'ab negative': 'AB-',
    'ab-': 'AB-',
  };
  return map[key] || s;
}

function discipline(raw) {
  const s = String(raw || '').trim();
  const key = s.toLowerCase().replace(/\s+/g, ' ');
  if (!s || key === 'not mentioned' || key === '1st year') return 'Not Mentioned';
  if (key === 'pre medical' || key === 'pre-medical') return 'Pre-Medical';
  if (key === 'computer science') return 'Computer Science';
  if (key === 'bs english') return 'BS English';
  if (key === 'bs economics') return 'BS Economics';
  if (key === 'bs botany') return 'BS Botany';
  return s;
}

function enrollment(raw) {
  const key = String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (key === 'morning' || key === 'morning shift') return 'Morning Shift';
  if (key === 'self-finance' || key === 'self finance') return 'Self Finance';
  if (key === 'evening' || key === 'evening shift') return 'Evening Shift';
  return 'BS Level';
}

function findPhoto(dir, roll) {
  const files = fs.readdirSync(dir);
  const wanted = String(roll).trim().toLowerCase();
  const hit = files.find((file) => path.parse(file).name.toLowerCase() === wanted);
  if (hit) return hit;
  if (wanted === 'new student') {
    return files.find((file) => path.parse(file).name.toLowerCase().replace(/[_ ]/g, '') === 'newstudent') || null;
  }
  return null;
}

function readRows(file) {
  const wb = XLSX.readFile(path.join(root, file));
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
}

const cohorts = [
  {
    label: '1st year (Max)',
    file: 'public/student/BS/BS_DATA/Max/Max.xlsx',
    picDir: 'public/student/BS/BS_DATA/Max/Max_pic',
    kind: 'max',
  },
  {
    label: 'BS English 3rd Semester',
    file: 'public/student/BS/BS_DATA/Bs_English_3rd_semester/English_3rd_semester.xlsx',
    picDir: 'public/student/BS/BS_DATA/Bs_English_3rd_semester/Bs_English_3rd_semester_pic',
    kind: 'bs',
    classYear: '3rd Semester',
    session: '2025-2029',
    fallbackClass: 'BS English',
  },
  {
    label: 'BS Economics',
    file: 'public/student/BS/BS_DATA/Bs_economics_7th_sesmester/Economics_7_semester.xlsx',
    picDir: 'public/student/BS/BS_DATA/Bs_economics_7th_sesmester/Economics_7th_pic',
    kind: 'economics',
  },
  {
    label: 'BS Botany 3rd Semester',
    file: 'public/student/BS/BS_DATA/Bs botany 3rd semester/Botany_3rd_semester.xlsx',
    picDir: 'public/student/BS/BS_DATA/Bs botany 3rd semester/Bs botany 3rd semester pic',
    kind: 'bs',
    classYear: '3rd Semester',
    session: '2025-2029',
    fallbackClass: 'BS Botany',
  },
];

const used = new Set();
const students = [];
const missing = [];

for (const cohort of cohorts) {
  const rows = readRows(cohort.file);
  for (const row of rows) {
    const name = String(row.Name || '').trim();
    const roll = String(row['Roll No'] || '').trim();
    let slug = slugify(name, roll);
    if (used.has(slug)) slug = `${slug}-${row['S.No']}`;
    used.add(slug);

    const photo = findPhoto(path.join(root, cohort.picDir), roll);
    if (!photo) missing.push(`${cohort.label}: ${roll} ${name}`);

    let classYear = cohort.classYear || '';
    let session = cohort.session || '';
    let className = discipline(row.Discipline) || cohort.fallbackClass || '';
    let enroll = 'BS Level';

    if (cohort.kind === 'max') {
      classYear = '1st year';
      session = '2026-2028';
      enroll = enrollment(row['Enrollment Types']);
    } else if (cohort.kind === 'economics') {
      const level = String(row.Class || '').trim().toLowerCase();
      if (level.includes('7')) {
        classYear = '7th Semester';
        session = '2023-2027';
      } else if (level.includes('5')) {
        classYear = '5th Semester';
        session = '2024-2028';
      } else if (level.includes('3')) {
        classYear = '3rd Semester';
        session = '2025-2029';
      } else {
        classYear = String(row.Class || '').trim();
        session = '';
      }
      className = discipline(row.Discipline) || 'BS Economics';
    }

    const relPhoto = photo ? `${cohort.picDir.replace(/^public\/student\//, '')}/${photo}` : '';
    students.push({
      group: cohort.label,
      slug,
      name,
      fatherName: String(row['Father Name'] || '').trim(),
      class: className,
      classYear,
      rollNo: roll,
      enrollmentType: enroll,
      session,
      dob: String(row['Date of Birth'] || '').trim(),
      bloodGroup: blood(row['Blood Group']),
      phone: String(row['Contact Number'] || '').trim(),
      address: String(row.Address || '').trim(),
      photoFile: relPhoto,
      url: `https://gcpeshawar.com/student/${encrypt(slug)}`,
    });
  }
}

if (missing.length) {
  console.error('MISSING PHOTOS');
  console.error(missing.join('\n'));
  process.exit(1);
}

const body = students
  .map(
    (s) => `  {
    slug: '${esc(s.slug)}',
    name: '${esc(s.name)}',
    fatherName: '${esc(s.fatherName)}',
    class: '${esc(s.class)}',
    classYear: '${esc(s.classYear)}',
    rollNo: '${esc(s.rollNo)}',
    enrollmentType: '${esc(s.enrollmentType)}',
    session: '${esc(s.session)}',
    admissionNo: '${esc(s.rollNo)}',
    dob: '${esc(s.dob)}',
    bloodGroup: '${esc(s.bloodGroup)}',
    cnic: '',
    phone: '${esc(s.phone)}',
    address: '${esc(s.address)}',
    status: 'Active',
    photoFile: '${esc(s.photoFile)}',
  }`,
  )
  .join(',\n');

const ts = `import type { StudentRecord } from '../types/student';

/** BS_DATA batch.
 *  Max folder: 1st year, enrollment type taken from each card (Morning Shift / Self Finance), session 2026-2028.
 *  3rd semester: session 2025-2029. 5th semester: session 2024-2028. 7th semester: session 2023-2027.
 */
export const BS_DATA_STUDENTS: StudentRecord[] = [
${body},
];
`;

fs.writeFileSync(path.join(root, 'src/data/bsDataStudents.ts'), ts);

const lines = ['# BS_DATA students', `# Count: ${students.length}`, ''];
let current = '';
for (const s of students) {
  if (s.group !== current) {
    current = s.group;
    lines.push('', `# ${current}`);
  }
  lines.push(
    [s.rollNo, s.name, s.class, s.classYear, s.enrollmentType, s.session, s.url].join('\t'),
  );
}
fs.writeFileSync(path.join(root, 'public/student/BS/BS_DATA/URLS-bs-data.txt'), `${lines.join('\n')}\n`);
console.log(`wrote ${students.length} students`);
