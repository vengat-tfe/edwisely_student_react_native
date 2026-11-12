// The ML problem catalogue — transcribed from the prototype's `PG_ML_PROBLEMS`.
//
// A problem is a notebook with a statement, medal tiers and (for a Guided one) a step checklist
// that ticks itself off from facts the kernel reports (`MlFacts`). `hidden`/`hiddenRows` describe
// the held-back rows a submission is SCORED on; those rows live on the server, not in the app
// (see services/datasets.ts for why).
import { newCell } from '../utils';
import type { MlProblem, NotebookCell } from '../types';

const cells = (specs: ['md' | 'code', string][]): NotebookCell[] =>
  specs.map(([t, src]) => newCell(t, src));

export const ML_PROBLEMS: MlProblem[] = [
  {
    id: 'ml-house',
    title: 'House price prediction',
    task: 'regression',
    mode: 'Guided',
    level: 'Beginner',
    data: 'houses_train.csv',
    hidden: '_houses_hidden.csv',
    target: 'price_lakh',
    hiddenRows: 100,
    metric: 'R²',
    metricHelp:
      'R² says how much of the variation in price your model explains. 1.0 is perfect; 0 is no better than guessing the average price.',
    tiers: [
      { name: 'Bronze', threshold: 0.7, points: 40 },
      { name: 'Silver', threshold: 0.8, points: 80 },
      { name: 'Gold', threshold: 0.88, points: 120 },
    ],
    statement:
      'Estimate the price of a flat from its size, number of bedrooms, age, distance to the city centre and parking. Train on 400 listings; your predict(df) is scored on 100 listings you never see.',
    columns: [
      ['area_sqft', 'Carpet area in square feet'],
      ['bedrooms', 'Number of bedrooms'],
      ['age_years', 'Age of the building'],
      ['distance_km', 'Distance to the city centre'],
      ['parking', 'Covered parking slots'],
      ['price_lakh', 'Price in ₹ lakh (what you predict)'],
    ],
    steps: [
      {
        t: 'Load the data',
        d: 'Read houses_train.csv into a DataFrame called df.',
        hint: 'pd.read_csv("houses_train.csv")',
        fact: 'df_shape',
        rows: 400,
      },
      {
        t: 'Explore it',
        d: 'Draw at least one chart. Which column moves price the most?',
        hint: 'A scatter of distance_km against price_lakh is a good start.',
        fact: 'plotted',
      },
      {
        t: 'Split train and test',
        d: 'Hold back 20% of rows to test on: X_train, X_test, y_train, y_test.',
        hint: 'train_test_split(X, y, test_size=0.2, random_state=42)',
        fact: 'split',
      },
      {
        t: 'Train a model',
        d: 'Fit a LinearRegression called model on the training rows.',
        hint: 'model.fit(X_train, y_train)',
        fact: 'model_fitted',
      },
      {
        t: 'Evaluate',
        d: 'Check R² on your test rows with evaluate(y_test, predictions).',
        hint: 'from sastra import evaluate',
        fact: 'evaluated',
      },
    ],
    nudges: [
      'Silver usually needs a better feature: price falls off fast near the centre, so try adding np.log(distance_km) as a column.',
      'Gold usually needs a model that can bend: try GradientBoostingRegressor or RandomForestRegressor.',
    ],
    starter: () =>
      cells([
        ['md', '### Step 1 · Load the data'],
        ['code', 'import pandas as pd\n\ndf = pd.read_csv("houses_train.csv")\ndf.head()'],
        ['md', '### Step 2 · Explore'],
        ['code', 'df.describe().round(1)'],
        [
          'code',
          'import matplotlib.pyplot as plt\n\nplt.scatter(df["distance_km"], df["price_lakh"], s=10, alpha=0.6)\nplt.xlabel("Distance to city centre (km)")\nplt.ylabel("Price (₹ lakh)")\nplt.show()',
        ],
        ['md', '### Step 3 · Split into train and test'],
        [
          'code',
          'from sklearn.model_selection import train_test_split\n\nFEATURES = ["area_sqft", "bedrooms", "age_years", "distance_km"]\nX = df[FEATURES]\ny = df["price_lakh"]\nX_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)\nprint(len(X_train), "rows to train on,", len(X_test), "to test")',
        ],
        ['md', '### Step 4 · Train a model'],
        [
          'code',
          'from sklearn.linear_model import LinearRegression\n\nmodel = LinearRegression()\n# TODO: fit the model on X_train and y_train\n',
        ],
        ['md', '### Step 5 · Evaluate'],
        ['code', 'from sastra import evaluate\n\nevaluate(y_test, model.predict(X_test))'],
        [
          'md',
          '### Submit\nThe grader calls `predict(df)` on houses you have not seen. Keep it in step with the features your model uses.',
        ],
        ['code', 'def predict(new_df):\n    return model.predict(new_df[FEATURES])'],
      ]),
  },
  {
    id: 'ml-iris',
    title: 'Iris species',
    task: 'classification',
    mode: 'Open',
    level: 'Beginner',
    data: 'iris_train.csv',
    hidden: '_iris_hidden.csv',
    target: 'species',
    hiddenRows: 30,
    metric: 'Accuracy',
    metricHelp: 'Accuracy is the share of flowers whose species you predict correctly.',
    tiers: [
      { name: 'Bronze', threshold: 0.85, points: 30 },
      { name: 'Silver', threshold: 0.93, points: 60 },
      { name: 'Gold', threshold: 0.97, points: 90 },
    ],
    statement:
      'Predict the species of an iris flower from four measurements. No steps this time: explore, pick a model, and write predict(df) that returns one species name per row. Scored on 30 hidden flowers.',
    columns: [
      ['sepal_length', 'cm'],
      ['sepal_width', 'cm'],
      ['petal_length', 'cm'],
      ['petal_width', 'cm'],
      ['species', 'setosa, versicolor or virginica (what you predict)'],
    ],
    steps: null,
    nudges: [
      'Petal measurements separate the species better than sepals. Plot them.',
      'KNeighborsClassifier, DecisionTreeClassifier and LogisticRegression all do well here; compare them.',
    ],
    starter: () =>
      cells([
        ['code', 'import pandas as pd\n\ndf = pd.read_csv("iris_train.csv")\ndf.head()'],
        [
          'md',
          '### Your turn\nExplore the data, train a classifier called `model`, and check it with `evaluate()` from `sastra`.',
        ],
        ['code', '# Build and train your model here\n'],
        [
          'code',
          'def predict(new_df):\n    # return one species name per row\n    return model.predict(new_df)',
        ],
      ]),
  },
];

/** `ML_PROBLEMS` is a non-empty literal, so the fallback is always defined. */
const FIRST = ML_PROBLEMS[0] as MlProblem;

export const mlProblem = (id: string): MlProblem => ML_PROBLEMS.find((p) => p.id === id) ?? FIRST;

/** The highest tier a metric value reaches, or null (prototype `pgmTier`). */
export const tierFor = (p: MlProblem, value: number): MlProblem['tiers'][number] | null => {
  let hit: MlProblem['tiers'][number] | null = null;
  p.tiers.forEach((t) => {
    if (value >= t.threshold) hit = t;
  });
  return hit;
};

/** Is this guided step done, given what the kernel reported? (prototype's per-step `done`). */
export const stepDone = (
  step: MlProblem['steps'] extends (infer S)[] | null ? S : never,
  facts: import('../types').MlFacts | null,
): boolean => {
  if (!facts) return false;
  if (step.fact === 'df_shape') {
    return !!facts.df_shape && facts.df_shape[0] === step.rows;
  }
  return !!facts[step.fact];
};
