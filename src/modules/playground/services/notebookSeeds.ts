// Starter and seeded notebooks (the prototype's `pgNewNotebook` and `PG_NB_SEEDS`).
import type { CellType } from '../types';

export interface SeedCell {
  type: CellType;
  src: string;
}

/** A brand-new notebook: the two imports every session starts with, then an empty cell. */
export const NOTEBOOK_SEED_CELLS: SeedCell[] = [
  { type: 'code', src: 'import pandas as pd\nimport matplotlib.pyplot as plt\n' },
  { type: 'code', src: '' },
];

/** "Iris · first classifier" — the seeded notebook the home screen shows. */
export const IRIS_CELLS: SeedCell[] = [
  {
    type: 'md',
    src: '# Iris species classifier\nThree kinds of iris, four measurements each. Can a simple model tell them apart?',
  },
  { type: 'code', src: 'import pandas as pd\n\ndf = pd.read_csv("iris.csv")\ndf.head()' },
  { type: 'code', src: 'df["species"].value_counts()' },
  {
    type: 'code',
    src: 'import matplotlib.pyplot as plt\n\nfor name, group in df.groupby("species"):\n    plt.scatter(group["petal_length"], group["petal_width"], label=name, s=14)\nplt.xlabel("Petal length (cm)")\nplt.ylabel("Petal width (cm)")\nplt.legend()\nplt.show()',
  },
  {
    type: 'md',
    src: "Petal size almost separates the species on its own. Let's see what **k-nearest neighbours** does with all four measurements.",
  },
  {
    type: 'code',
    src: 'from sklearn.model_selection import train_test_split\nfrom sklearn.neighbors import KNeighborsClassifier\n\nX = df.drop(columns="species")\ny = df["species"]\nX_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=1, stratify=y)\n\nmodel = KNeighborsClassifier(n_neighbors=5)\nmodel.fit(X_train, y_train)',
  },
  { type: 'code', src: 'from sastra import evaluate\n\nevaluate(y_test, model.predict(X_test))' },
];

/** "Diabetes · linear regression" — the second seeded notebook. */
export const DIABETES_CELLS: SeedCell[] = [
  {
    type: 'md',
    src: '# Predicting diabetes progression\nReal data from 442 patients (bundled with scikit-learn). The target is a disease progression score one year later.',
  },
  {
    type: 'code',
    src: 'import pandas as pd\n\ndf = pd.read_csv("diabetes.csv")\ndf.describe().round(1)',
  },
  {
    type: 'code',
    src: 'import matplotlib.pyplot as plt\n\ncorr = df.corr()["progression"].drop("progression").sort_values()\ncorr.plot(kind="barh", color="#7E4A8E")\nplt.title("Correlation with progression")\nplt.show()',
  },
  {
    type: 'code',
    src: 'from sklearn.model_selection import train_test_split\nfrom sklearn.linear_model import LinearRegression\nfrom sastra import evaluate\n\nX = df.drop(columns="progression")\ny = df["progression"]\nX_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=0)\nmodel = LinearRegression().fit(X_train, y_train)\nevaluate(y_test, model.predict(X_test))',
  },
  { type: 'code', src: 'print(model.coef_.round(2))\nprint(model.feature_names)' },
];
