const scans = [
  'https://khsaa.org/httpdocs/records/basketball/girlsboxscores/1987%20Girls/1987%2004%20First%20Round%20Belfry%20vs%20Henry%20Clay.pdf',
  'https://khsaa.org/httpdocs/records/basketball/girlsboxscores/1996%20Girls/1996%2007%20First%20Round%20Pulaski%20County%20vs%20Belfry.pdf',
  'https://khsaa.org/httpdocs/records/basketball/girlsboxscores/1997%20Girls/1997%2005%20First%20Round%20Belfry%20vs%20Apollo.pdf',
  'https://khsaa.org/httpdocs/records/basketball/girlsboxscores/1999%20Girls/1999%2001%20First%20Round%20Harlan%20vs%20Belfry.pdf',
  'https://khsaa.org/httpdocs/records/basketball/girlsboxscores/2010%20Girls/2010%2006%20First%20Round%20Scott%20County%20vs%20Belfry.pdf',
  'https://khsaa.org/httpdocs/records/basketball/girlsboxscores/1984%20Girls/1984%2007%20First%20Round%20Belfrey%20vs.%20Southern.pdf',
  'https://khsaa.org/httpdocs/records/basketball/girlsboxscores/1984%20Girls/1984%2012%20Quarterfinals%20Belfrey%20vs.%20Franklin%20Simpson.pdf',
  'https://khsaa.org/httpdocs/records/basketball/girlsboxscores/1984%20Girls/1984%2013%20Semifinals%20Belfrey%20vs.%20Atherton.pdf',
  'https://khsaa.org/httpdocs/records/basketball/girlsboxscores/1984%20Girls/1984%2015%20Championship%20Marshall%20Co.%20vs.%20Belfrey.pdf',
]
export const regional = 'https://khsaa.org/records/basketball/gbk-recordbook_regionalchampions.pdf#page=2'
export const players = [
  {
    season: '2007–08',
    source: 'https://www.khsaa.org/basketball/regularseason/2008/statsgit.htm',
    body: 'Shae Deskins scored 563 in 26 regular season games, 21.7 per game.',
  },
  {
    season: '2008–09',
    source: 'https://www.khsaa.org/basketball/regularseason/2009/statsgit.htm',
    body: 'Jillnell Bevins scored 616 in 27 games, 22.8 per game.',
  },
  {
    season: '2016–17',
    source: 'https://khsaa.org/basketball/regularseason/2016/statsgit.htm',
    body: 'Kailee Rash made 76 threes in 29 games.',
  },
  {
    season: '2019–20',
    source: 'https://khsaa.org/2019-20-girls-basketball-stat-leaders/',
    body: 'Katlyn Ball led the state in rebounds per game with 420 in 29, averaging 14.5. She ranked eighth in scoring at 22.7 per game.',
  },
  {
    season: '2020–21',
    source: 'https://khsaa.org/2020-21-girls-basketball-stat-leaders/',
    body: 'Kyera Thornsbury scored 529 points in 28 games.',
  },
  {
    season: '2023–24',
    source: 'https://khsaa.org/2023-2024-girls-basketball-stats-leaders/',
    body: 'Jaaliyah Warren hit 96 threes and ranked fourth in makes per game. Jenna Sparks grabbed 348 rebounds. Both played 30 games.',
  },
  {
    season: '2024–25',
    source: 'https://khsaa.org/2024-2025-girls-basketball-stat-leaders/',
    body: 'Lexi Mapes collected 239 rebounds in 22 reported games.',
  },
  {
    season: '2025–26',
    source: 'https://khsaa.org/2025-2026-girls-basketball-stat-leaders/',
    body: 'Emma Dixon made 76 threes. Mapes collected 310 rebounds. Each line covers 29 games.',
  },
]
export const finalists = [
  [21, 'Cindy Stuart', '15 points, 13 rebounds'],
  [40, 'Rhonda Charles', '8 points, 4 rebounds'],
  [11, 'Kathy Spinks', '19 points, 19 rebounds'],
  [20, 'Tammy Tussey', '6 points, 7 rebounds'],
  [12, 'Sabrina Tussey', '5 points, 3 assists'],
  [30, 'G. Fluty', 'Played'],
  [10, 'Penny Hunt', ''],
  [44, 'A. Gilliam', ''],
  [23, 'Tammy Williamson', ''],
  [34, 'Beth Hunt', ''],
  [55, 'Dorothy Sammons', ''],
  [45, 'Karen Blackburn', ''],
] as const
export const years = [1984, 1987, 1996, 1997, 1999, 2010]
export const games: Record<number, [string, string, string, string, string][]> = {
  1984: [
    [
      'First round',
      'Southern',
      '52–51',
      scans[5],
      'Kathy Spinks scored 24 and grabbed 16 rebounds. Belfry had 31 seconds to erase a two-point deficit.',
    ],
    [
      'Quarterfinal',
      'Franklin-Simpson',
      '52–49',
      scans[6],
      'Tied at 49 with four seconds left, Kathy Spinks hit a layup, drew a foul and made the free throw.',
    ],
    [
      'Semifinal',
      'Atherton',
      '40–35',
      scans[7],
      'Belfry opened up a 15–4 lead, scored just two points in the second quarter and went into halftime up one. Spinks finished with 14. Rhonda Charles added 10.',
    ],
    [
      'Final',
      'Marshall County',
      '53–55',
      scans[8],
      'Sixteen lead changes. The Lady Pirates finished 32–4. Marshall County finished 34–0. Spinks and Sabrina Tussey made the all-tournament team.',
    ],
  ],
  1987: [['First round', 'Henry Clay', '60–86', scans[0], '']],
  1996: [['First round', 'Pulaski County', '58–80', scans[1], '']],
  1997: [['First round', 'Apollo', '32–59', scans[2], '']],
  1999: [['First round', 'Harlan', '48–66', scans[3], '']],
  2010: [
    [
      'First round',
      'Scott County',
      '54–65',
      scans[4],
      'Jillnell Bevins scored 24 points, Meghan Staten added 12 and Jackelyn Stack finished with 10.',
    ],
  ],
}
export const late = [
  ['0:31', '49', '51', 'Belfry trails by two.'],
  ['0:06', '51', '51', 'Kathy Spinks ties it with a layup.'],
  [
    '0:03',
    '51',
    '51',
    'Southern calls a timeout with none left. A technical foul sends Sabrina Tussey to the line.',
  ],
  ['Final', '52', '51', 'Tussey sinks the deciding free throw. Belfry moves on.'],
]
export const quarters = [
  ['Q1', '18', '16', 'Belfry takes the first quarter by two.'],
  ['Half', '31', '34', 'Marshall County leads by three at the break.'],
  ['Q3', '43', '44', 'One point separates the teams heading into the fourth.'],
  [
    'Final',
    '53',
    '55',
    'Kathy Spinks finishes with 19 points and 19 rebounds. Cindy Stuart adds 15 points and 13 rebounds.',
  ],
]
