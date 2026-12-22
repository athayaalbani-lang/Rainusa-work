'use strict';

// Local training times (WIB), formatted for the English quotation.
const trainingTimes = new Map([
  ['Fortigate', '09.00-16.00'],
  ['MikroTik MTCNA', '09.00-16.00'],
  ['MikroTik MTCRE', '09.00-16.00'],
  ['MikroTik MTCNA + MTCRE (Combo)', '09.00-16.00'],
  ['ISO 9001:2026 Awareness', '09.00-16.30'],
  ['ISO 14001:2026 Awareness', 'Day 1: 09.00-16.30 / Day 2: 09.00-16.00'],
]);

function scheduleLines(item) {
  const date = 'Date: '+(item.schedule || '-');
  if (item.name === 'ISO 14001:2026 Awareness' && item.time === trainingTimes.get(item.name)) {
    return [date, ...item.time.split(' / ')];
  }
  return [date, 'Time: '+(item.time || '-')];
}

// Published training fee per pack in IDR. Missing fees require manual entry.
const trainingFees = new Map([
  ['MikroTik MTCNA', 3500000],
  ['MikroTik MTCRE', 2500000],
  ['MikroTik MTCNA + MTCRE (Combo)', 5000000],
]);

// Only explicit training durations from the syllabus. Exam prerequisites are excluded.
const trainingDays = new Map([
  ['Fortigate', 3],
  ['MikroTik MTCNA', 3],
  ['MikroTik MTCRE', 2],
  ['MikroTik MTCNA + MTCRE (Combo)', 5],
  ['ISO 9001:2026 Awareness', 2],
  ['ISO 14001:2026 Awareness', 2],
]);

// Offline catalogue from https://rainusa.net/silabus
const programs = {
  "CompTIA": [
    "CompTIA A+",
    "CompTIA Data+",
    "CompTIA Project+",
    "CompTIA Security+"
  ],
  "Cybersecurity": [
    "Computer Security Awareness"
  ],
  "Design & Creative": [
    "Adobe Illustrator"
  ],
  "Design & Engineering": [
    "AutoCAD 2D & 3D"
  ],
  "ISO & Management": [
    "ISO 14001:2026 Awareness",
    "ISO 9001:2026 Awareness"
  ],
  "ISO & Security": [
    "Fortigate"
  ],
  "IT Specialist": [
    "IT Specialist - Artificial Intelligence",
    "IT Specialist - Cloud Computing",
    "IT Specialist - Cybersecurity",
    "IT Specialist - Data Analytics",
    "IT Specialist - Network Security",
    "IT Specialist - Networking",
    "IT Specialist - Python",
    "IT Specialist - Software Development"
  ],
  "Infrastructure": [
    "Data Center Infrastructure & Operations"
  ],
  "Microsoft": [
    "Microsoft Azure Administrator",
    "Microsoft Excel",
    "Microsoft Excel Advance",
    "Microsoft Office",
    "Microsoft Office 365 Security Administration",
    "Microsoft Power BI",
    "Microsoft Project"
  ],
  "MikroTik": [
    "MikroTik MTCNA",
    "MikroTik MTCNA + MTCRE (Combo)",
    "MikroTik MTCRE"
  ],
  "Programming": [
    "C++ Programming"
  ],
  "Programming & Web": [
    "Web Programming dengan PHP"
  ]
};
