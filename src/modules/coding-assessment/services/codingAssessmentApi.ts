// 🔧 FAKE API — replace each body with a real api.get/post(...) call when the
// backend is ready. Do NOT change the function names or return types.
// Search "FAKE API" in the repo to find every spot to swap.

import type { CodingTest, CodingTestItem } from '../types';

const delay = <T>(value: T): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), 400));

const FAKE_LIST: CodingTestItem[] = [
  {
    id: 'cs2007-c1',
    title: 'Data Structures — Coding Test',
    course: 'Data Structures & Algorithms',
    code: 'CS2007-C1',
    durationMin: 30,
    totalMarks: 100,
    totalProblems: 4,
    languages: ['JavaScript', 'Python', 'Java', 'C++'],
  },
];

const FAKE_TESTS: Record<string, CodingTest> = {
  'cs2007-c1': {
    id: 'cs2007-c1',
    title: 'Data Structures — Coding Test',
    course: 'Data Structures & Algorithms',
    code: 'CS2007-C1',
    durationMin: 30,
    totalMarks: 100,
    totalProblems: 4,
    languages: ['JavaScript', 'Python', 'Java', 'C++'],
    instructions: [
      'This coding test has 4 problems to be solved in the in-app editor.',
      'Run your code against the sample tests as often as you like; Submit to run the full (hidden) test suite.',
      'Each problem is auto-graded on correctness and shows how many test cases passed.',
      'You may switch languages per problem. Your code is auto-saved as you type.',
      'The editor is timed and monitored — tab switches, copy/paste from outside, and network drops are flagged.',
    ],
    problems: [
      {
        id: 'p1',
        title: 'Longest Substring Without Repeating Characters',
        difficulty: 'Medium',
        marks: 30,
        topic: 'Strings · Sliding Window',
        acceptance: '34%',
        statement:
          'Given a string `s`, find the length of the **longest substring** without repeating characters.\n\nA substring is a contiguous, non-empty sequence of characters within the string. Return the length of the longest substring in which **no character repeats**.',
        constraints: [
          '0 ≤ s.length ≤ 5×10⁴',
          '`s` consists of English letters, digits, symbols and spaces.',
        ],
        examples: [
          { in: 's = "abcabcbb"', out: '3', note: 'The answer is "abc", with length 3.' },
          { in: 's = "bbbbb"', out: '1', note: 'The answer is "b", with length 1.' },
          { in: 's = "pwwkew"', out: '3', note: '"wke" has length 3.' },
        ],
        starter: {
          JavaScript: 'function lengthOfLongestSubstring(s) {\n  // your code here\n  \n}',
          Python: 'def length_of_longest_substring(s):\n    # your code here\n    pass',
          Java: 'class Solution {\n  public int lengthOfLongestSubstring(String s) {\n    // your code here\n  }\n}',
          'C++': 'int lengthOfLongestSubstring(string s) {\n  // your code here\n}',
        },
        tests: [
          { in: '"abcabcbb"', exp: '3' },
          { in: '"bbbbb"', exp: '1' },
          { in: '"pwwkew"', exp: '3' },
          { in: '""', exp: '0' },
          { in: '"dvdf"', exp: '3' },
        ],
        hiddenCount: 18,
        hint: 'Slide a window with two pointers; track seen characters in a set and shrink from the left on a repeat.',
        graded: {
          rubric: [
            {
              c: 'Correctness (all tests)',
              m: 18,
              lv: ['Many tests fail', 'Most tests pass', 'All tests pass'],
            },
            {
              c: 'Time complexity',
              m: 7,
              lv: ['Brute force O(n²)', 'Suboptimal', 'Optimal O(n) sliding window'],
            },
            {
              c: 'Edge cases',
              m: 5,
              lv: ['Misses empty/edge', 'Some handled', 'Empty & repeats handled'],
            },
          ],
          strengths: [
            'Correct sliding-window idea with two pointers',
            'Handles the empty-string and single-character cases',
          ],
          improve: [
            'Avoid re-scanning the window — move the left pointer directly past the last duplicate',
            'Add a comment explaining the set/most-recent-index invariant',
          ],
        },
      },
      {
        id: 'p2',
        title: 'Merge Intervals',
        difficulty: 'Medium',
        marks: 30,
        topic: 'Arrays · Sorting',
        acceptance: '47%',
        statement:
          'Given an array of `intervals` where `intervals[i] = [startᵢ, endᵢ]`, **merge all overlapping intervals** and return an array of the non-overlapping intervals that cover all the input.\n\nTwo intervals [a, b] and [c, d] overlap if c ≤ b.',
        constraints: [
          '1 ≤ intervals.length ≤ 10⁴',
          'intervals[i].length = 2',
          '0 ≤ startᵢ ≤ endᵢ ≤ 10⁴',
        ],
        examples: [
          {
            in: 'intervals = [[1,3],[2,6],[8,10],[15,18]]',
            out: '[[1,6],[8,10],[15,18]]',
            note: '[1,3] and [2,6] overlap, so merge them into [1,6].',
          },
          {
            in: 'intervals = [[1,4],[4,5]]',
            out: '[[1,5]]',
            note: '[1,4] and [4,5] are considered overlapping.',
          },
        ],
        starter: {
          JavaScript: 'function merge(intervals) {\n  // your code here\n  \n}',
          Python: 'def merge(intervals):\n    # your code here\n    pass',
          Java: 'class Solution {\n  public int[][] merge(int[][] intervals) {\n    // your code here\n  }\n}',
          'C++':
            'vector<vector<int>> merge(vector<vector<int>>& intervals) {\n  // your code here\n}',
        },
        tests: [
          { in: '[[1,3],[2,6],[8,10],[15,18]]', exp: '[[1,6],[8,10],[15,18]]' },
          { in: '[[1,4],[4,5]]', exp: '[[1,5]]' },
          { in: '[[1,4]]', exp: '[[1,4]]' },
        ],
        hiddenCount: 22,
        hint: 'Sort by start, then sweep: extend the current interval while the next start is within the current end.',
        graded: {
          rubric: [
            {
              c: 'Correctness (all tests)',
              m: 18,
              lv: ['Many tests fail', 'Most tests pass', 'All tests pass'],
            },
            {
              c: 'Approach & sorting',
              m: 7,
              lv: ['Unsorted / O(n²)', 'Sorts but messy merge', 'Sort + single sweep'],
            },
            {
              c: 'Edge cases',
              m: 5,
              lv: ['Misses touching', 'Some handled', 'Touching & single handled'],
            },
          ],
          strengths: [
            'Sorts by start then sweeps in one pass',
            'Correctly merges touching intervals like [1,4] and [4,5]',
          ],
          improve: [
            'Merge in place to save the extra output array',
            'State the overlap condition (c ≤ b) explicitly in a comment',
          ],
        },
      },
      {
        id: 'p3',
        title: 'Two Sum',
        difficulty: 'Easy',
        marks: 20,
        topic: 'Arrays · Hashing',
        acceptance: '49%',
        statement:
          'Given an array of integers `nums` and an integer `target`, return the **indices of the two numbers** that add up to `target`.\n\nYou may assume each input has **exactly one solution**, and you may not use the same element twice. Return the answer in any order.',
        constraints: [
          '2 ≤ nums.length ≤ 10⁴',
          '−10⁹ ≤ nums[i] ≤ 10⁹',
          'Only one valid answer exists.',
        ],
        examples: [
          {
            in: 'nums = [2,7,11,15], target = 9',
            out: '[0,1]',
            note: 'nums[0] + nums[1] == 9, so return [0, 1].',
          },
          { in: 'nums = [3,2,4], target = 6', out: '[1,2]' },
        ],
        starter: {
          JavaScript: 'function twoSum(nums, target) {\n  // your code here\n  \n}',
          Python: 'def two_sum(nums, target):\n    # your code here\n    pass',
          Java: 'class Solution {\n  public int[] twoSum(int[] nums, int target) {\n    // your code here\n  }\n}',
          'C++': 'vector<int> twoSum(vector<int>& nums, int target) {\n  // your code here\n}',
        },
        tests: [
          { in: '[2,7,11,15], 9', exp: '[0,1]' },
          { in: '[3,2,4], 6', exp: '[1,2]' },
          { in: '[3,3], 6', exp: '[0,1]' },
        ],
        hiddenCount: 12,
        hint: "Store each value's index in a hash map as you scan; for each value check if target − value was already seen.",
        graded: {
          rubric: [
            {
              c: 'Correctness (all tests)',
              m: 12,
              lv: ['Many tests fail', 'Most tests pass', 'All tests pass'],
            },
            {
              c: 'Hashing efficiency',
              m: 5,
              lv: ['Nested loops O(n²)', 'Partial map use', 'Single-pass hash map'],
            },
            {
              c: 'Edge cases',
              m: 3,
              lv: ['Misses duplicates', 'Some handled', 'Duplicates handled'],
            },
          ],
          strengths: ['Single-pass hash-map lookup in O(n)', 'Returns indices in a valid order'],
          improve: [
            'Guard against using the same index twice when values are equal',
            'Return early as soon as the complement is found',
          ],
        },
      },
      {
        id: 'p4',
        title: 'Valid Parentheses',
        difficulty: 'Easy',
        marks: 20,
        topic: 'Stack · Strings',
        acceptance: '41%',
        statement:
          'Given a string `s` containing just the characters `()[]{}`, determine if the input string is **valid**.\n\nAn input string is valid if open brackets are closed by the **same type** of bracket, and in the **correct order**.',
        constraints: ['1 ≤ s.length ≤ 10⁴', '`s` consists only of the characters `()[]{}`.'],
        examples: [
          { in: 's = "()"', out: 'true' },
          { in: 's = "()[]{}"', out: 'true' },
          { in: 's = "(]"', out: 'false', note: 'Brackets are not closed by the same type.' },
        ],
        starter: {
          JavaScript: 'function isValid(s) {\n  // your code here\n  \n}',
          Python: 'def is_valid(s):\n    # your code here\n    pass',
          Java: 'class Solution {\n  public boolean isValid(String s) {\n    // your code here\n  }\n}',
          'C++': 'bool isValid(string s) {\n  // your code here\n}',
        },
        tests: [
          { in: '"()"', exp: 'true' },
          { in: '"()[]{}"', exp: 'true' },
          { in: '"(]"', exp: 'false' },
        ],
        hiddenCount: 14,
        hint: 'Push opening brackets onto a stack; on a closing bracket, the top of the stack must be its matching opener.',
        graded: {
          rubric: [
            {
              c: 'Correctness (all tests)',
              m: 12,
              lv: ['Many tests fail', 'Most tests pass', 'All tests pass'],
            },
            {
              c: 'Stack approach',
              m: 5,
              lv: ['No stack / ad-hoc', 'Stack with gaps', 'Clean stack matching'],
            },
            {
              c: 'Edge cases',
              m: 3,
              lv: ['Misses odd length', 'Some handled', 'Empty & unbalanced handled'],
            },
          ],
          strengths: [
            'Uses a stack to match opening and closing brackets',
            'Rejects mismatched and leftover-open cases',
          ],
          improve: [
            'Return false early when the string length is odd',
            'Use a map of closing→opening to shorten the matching logic',
          ],
        },
      },
    ],
  },
};

export const codingAssessmentApi = {
  list: (): Promise<CodingTestItem[]> => delay(FAKE_LIST),
  detail: (id: string): Promise<CodingTest> =>
    delay(FAKE_TESTS[id] ?? (FAKE_TESTS['cs2007-c1'] as CodingTest)),
};
