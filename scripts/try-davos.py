"""Try davos with the packages that Assignments 2 and 3 use, in a real notebook kernel.

    python scripts/try-davos.py a2|a3 davos|call|pip [folder for davos's files]

"davos" uses smuggle statements, "call" uses davos.smuggle(...), and "pip" is what the
assignments do today. Each notebook runs twice: the second run is "Restart and run all".
"""
import os
import platform
import re
import sys
import time
from pathlib import Path

import nbformat
from nbclient import NotebookClient
from nbclient.exceptions import CellExecutionError

DAVOS = "git+https://github.com/jeremymanning/davos@f6b568f20ce3c42f4d54aa6991badec7a1713f92"
CLUSTRIX = "clustrix[widget] @ git+https://github.com/ContextLab/clustrix@66293f79edf427c02a834579dc7d47d026fd0a0c"
# (package for pip, module, name in the notebook)
PACKAGES = {
    "a2": [("numpy", "numpy", "np"), ("pandas", "pandas", "pd"), ("matplotlib", "matplotlib", "matplotlib"),
           ("seaborn", "seaborn", "sns"), ("scikit-learn", "sklearn", "sklearn"), ("torch", "torch", "torch"),
           ("datasets", "datasets", "datasets"), ("transformers", "transformers", "transformers")],
    # datamapplot and umap go first: they need older versions of pandas and numpy than the newest ones
    "a3": [("datamapplot", "datamapplot", "datamapplot"), ("umap-learn", "umap", "umap"), ("numpy", "numpy", "np"), ("pandas", "pandas", "pd"), ("matplotlib", "matplotlib", "matplotlib"),
           ("scikit-learn", "sklearn", "sklearn"), ("torch", "torch", "torch"), ("datasets", "datasets", "datasets"),
           ("gensim", "gensim", "gensim"), ("sentence-transformers", "sentence_transformers", "sentence_transformers"),
           ("hypertools", "hypertools", "hyp"), (CLUSTRIX, "clustrix", "clustrix")],
}
USE = {
    "a2": """from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.naive_bayes import MultinomialNB
from transformers import TrainingArguments
import matplotlib.pyplot as plt
X = TfidfVectorizer().fit_transform(["win a prize now", "lunch on friday", "free prize", "notes from class"])
print("naive bayes:", MultinomialNB().fit(X, [1, 0, 1, 0]).predict(X))
print("torch:", float(torch.ones(3).sum()), "pandas rows:", len(pd.DataFrame({"a": np.arange(4)})))""",
    "a3": """from gensim.models import Word2Vec
from sentence_transformers import SentenceTransformer
from scipy.stats import spearmanr
from sklearn.decomposition import TruncatedSVD
rng = np.random.default_rng(0)
x = rng.normal(size=(60, 12))
print("umap:", umap.UMAP(n_neighbors=5).fit_transform(x).shape, "svd:", TruncatedSVD(2).fit_transform(x).shape)
print("word2vec:", Word2Vec([["a", "b", "c"]] * 20, vector_size=8, min_count=1).wv["a"].shape)
print("sentence-transformers:", SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2").encode(["hello"]).shape)
import ipywidgets
from importlib.metadata import distribution
def add(a, b):
    return a + b
from clustrix.utils import serialize_function
def heavy(n):
    import gensim, sklearn, sentence_transformers, datasets
    return umap.UMAP, np.zeros(n).sum()
from importlib.metadata import version
serialize_function(add, (2, 3), {})
needs = serialize_function(heavy, (3,), {})["required_packages"]
print("clustrix would install:", needs)
assert {"numpy", "gensim", "umap-learn"} <= {k.lower().replace("_", "-") for k in needs}, needs
assert all(version(k) == v for k, v in needs.items()), "versions differ from the notebook's"
print("clustrix:", clustrix.cluster, distribution("clustrix").read_text("direct_url.json"), "ipywidgets", ipywidgets.__version__, ipywidgets.__file__)
# next cell
from sklearn.model_selection import cross_val_score
from sklearn.naive_bayes import GaussianNB
print("n_jobs=-1:", cross_val_score(GaussianNB(), x, np.arange(60) % 2, n_jobs=-1, error_score="raise").shape)
import subprocess, sys
print("child:", subprocess.run([sys.executable, "-c", "import gensim; print(gensim.__version__)"], capture_output=True, text=True).stdout.strip() == gensim.__version__)""",
}


def cells(which, how):
    if which == "demo":  # the whole week 2 demo, which uses n_jobs=-1
        nb = nbformat.read(Path(__file__).with_name("try-davos-demo.ipynb"), as_version=4)
        yield from (c.source for c in nb.cells)
        return
    packages = PACKAGES[which]
    if how == "pip":
        yield "%pip install -q " + " ".join(f'"{p}"' for p, _, _ in packages)
        for _, module, name in packages:
            yield f"import {module} as {name}"
    else:
        yield f'%pip install -q "davos @ {DAVOS}"'
        yield f'import davos\ndavos.project = "{which}-{how}"'
        for package, module, name in packages:
            if how == "davos":
                yield f"smuggle {module} as {name}  # pip: {package}"
            else:
                yield f'{name} = davos.smuggle("{module}", "pip: {package}")'
    yield from USE[which].split("# next cell\n")


def run(which, how, label):
    nb = nbformat.v4.new_notebook(cells=[nbformat.v4.new_code_cell(c) for c in cells(which, how)])
    nb.metadata.kernelspec = {"name": "python3", "display_name": "Python 3", "language": "python"}
    client, failures, begin = NotebookClient(nb, timeout=1200), 0, time.time()
    with client.setup_kernel():
        for i, cell in enumerate(nb.cells):
            start, note = time.time(), "ok"
            try:
                client.execute_cell(cell, i)
            except CellExecutionError as e:
                failures, note = failures + 1, "FAILED"
                detail = re.sub(r"\x1b\[[0-9;]*m", "", str(e))[-2500:]
            print(f"[{label}] {note} {time.time() - start:6.1f}s  {cell.source.splitlines()[-1][:95]}", flush=True)
            if note != "ok":
                print("    " + detail.replace("\n", "\n    "), flush=True)
    for cell in nb.cells[-2:]:
        for out in cell.outputs:
            print("    " + out.get("text", "").strip().replace("\n", "\n    ")[:1500])
    print(f"[{label}] {failures} failures, {time.time() - begin:.0f}s in all", flush=True)
    return failures


def main():
    which, how = sys.argv[1:3]
    if len(sys.argv) > 3:
        os.environ["DAVOS_HOME"] = str(Path(sys.argv[3]).resolve())
        Path(sys.argv[3]).mkdir(parents=True, exist_ok=True)
    print(platform.platform(), "Python", platform.python_version(), "DAVOS_HOME:", ascii(os.environ.get("DAVOS_HOME")))
    first = run(which, how, "first run")
    second = run(which, how, "restart and run all")
    sys.exit(bool(first or second))


if __name__ == "__main__":
    main()
