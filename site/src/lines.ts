/** What the meter says when someone presses one of its parts. */

export const opening = 'i finally fixed the bug';

export const lines = [
  opening,
  'i miss you',
  'monday meeting at 9',
  'the traffic was bad but we made it',
  'happy diwali, everyone!',
  'i am not scared',
  'pizza and a movie tonight',
  'who ate my ramen?',
  'this is so unfair',
  'kem cho, majama',
];

/** For the stop marked “any”: nothing in it is about anything. */
export const plain = 'nothing much today';

/** One line for each stop on the dial. */
export const topics: Record<string, string> = {
  love: 'i love you',
  code: 'the bug is back',
  food: 'ramen for dinner',
  coffee: 'first coffee, then words',
  music: 'this song again',
  money: 'the rent is due',
  sleep: 'five more minutes in bed',
  sick: 'i have a fever',
  game: 'one more level',
  rain: 'it started raining',
  sun: 'hello, summer',
  cold: 'it is freezing in here',
  hot: 'this heatwave though',
  party: 'the wedding is on friday',
  cat: 'the cat did that',
  dog: 'who is a good boy',
  travel: 'my flight is at 6',
  laugh: 'that was hilarious',
  work: 'my boss replied all',
  study: 'exams start tomorrow',
  gym: 'leg day at the gym',
  spooky: 'the house is haunted',
  space: 'meet me on the moon',
  home: 'back on the sofa',
  photo: 'one more selfie',
  secret: 'it is a secret',
  phone: 'my battery is at 1%',
  drinks: 'a cocktail by the window',
  ocean: 'we saw a whale',
  garden: 'i water the plants',
  drive: 'stuck behind a train',
  idea: 'i have an idea',
  robot: 'a small robot said hi',
  xmas: 'one present left to wrap',
  ask: 'where did it go?',
};

/** A low line and a high line for each gauge. */
export const gauges = {
  mood: ['the worst, saddest mess', 'amazing, i love it'],
  energy: ['a quiet, peaceful, lazy day', 'wow, breaking news!'],
  control: ['i am worried and overwhelmed', 'we won and i am unstoppable'],
} as const;

export const pairs = [
  ['i am happy', 'i am not happy'],
  ['i am excited', 'i am very excited'],
  ['i am sad', 'i am sad but we won'],
  ['i am scared', 'i am not scared'],
] as const;
