export interface CardinalMissionPillar {
  readonly number: string;
  readonly title: string;
  readonly statement: string;
}

export interface FamilySongStanza {
  readonly id: string;
  readonly label: string;
  readonly lines: readonly string[];
}

export const NAFFS_ABOUT_CONTENT = {
  eyebrow: 'National Fellowship of Foursquare Students',
  heading: 'NaFFS: Who We Are!',
  establishedYear: '1994',
  annualGathering: 'Annual Congress',
  whoWeAreParagraphs: [
    'National Fellowship of Foursquare Students (NaFFS) is the national umbrella body of all the Foursquare Students Fellowships (FSF) existing in post-secondary and tertiary institutions of higher learning in Nigeria.',
    'It is the coordinating umbrella for all activities of the Foursquare Students’ Fellowships nationwide. NaFFS was established in the year 1994, and holds her Congress annually.',
  ] as const,
  whoWeAreSummary:
    'National Fellowship of Foursquare Students (NaFFS) is the national umbrella body of all the Foursquare Students Fellowships (FSF) existing in post-secondary and tertiary institutions of higher learning in Nigeria. It is the coordinating umbrella for all activities of the Foursquare Students’ Fellowships nationwide. NaFFS was established in the year 1994, and holds her Congress annually.',
  vision: {
    heading: 'Our Corporate Vision',
    statement:
      'To build the future of the church today, by raising an army of thorough-bred, spiritually vibrant, academically sound and totally committed Christ-like youths from post-secondary institutions in Nigeria.',
  },
  mission: {
    heading: 'Our Corporate Mission',
    intro: 'It’s a Four Legged Cardinal Mission;',
    pillars: [
      {
        number: '01',
        title: 'Salvation in Christ',
        statement:
          'To lead students to the Lord Jesus Christ and help them in embracing His salvation through faith in His atoning sacrifice on the cross.',
      },
      {
        number: '02',
        title: 'Self-Awareness & Potential',
        statement: 'To guide them in the process of self-awareness and discovery of potentials.',
      },
      {
        number: '03',
        title: 'Leadership Capacity',
        statement:
          'To build Capacity in them for Leadership responsibility through training and development.',
      },
      {
        number: '04',
        title: 'Campus & Societal Impact',
        statement:
          'To empower them to maximize their potentials on campus and upon graduation make positive influence on the church and society.',
      },
    ] as readonly CardinalMissionPillar[],
  },
  motto: {
    heading: 'Our Corporate Slogan / Motto',
    statement: 'Jesus Mandate, Our Mission.',
  },
  familySong: {
    heading: 'NaFFS Family Song',
    stanzas: [
      {
        id: 'stanza-1',
        label: 'Stanza I',
        lines: [
          'We are one body, we are one spirit',
          'We are one soul, we are family',
          'We build for tomorrow, the church today',
          'We are victorious through Jesus, our savior',
        ],
      },
      {
        id: 'stanza-2',
        label: 'Stanza II',
        lines: [
          'We are champions, conquerors',
          'Jesus’ mandate, our goal',
          'United we stand, in faith and love',
          'We are family, Foursquare students’ family',
          'We are one',
        ],
      },
    ] as readonly FamilySongStanza[],
  },
} as const;
