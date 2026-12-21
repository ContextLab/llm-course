/** Words that are typical of a cluster: frequent inside it, rare elsewhere (class-based TF-IDF, as in BERTopic). */

const COMMON = new Set(`a about above after all also although am an and any are area around as at based be became because been before began being
best between both but by called can city contains could century de did district do does due during each early east end english est family few first five
for form former formerly found founded four from full had has have he her high him his how i if in include included includes including into is it its
january february march april may june july august september october november december just km known la large last late later located long made main
major many member members more most much my name named national near new nine no north northern not now number of off often on one only or originally
other our out over own part people per place population published refer released s same second see served seven several she show since six small so some south southern
state states still such t team than that the their them then there these they third this those three through time title to town two under united until up used us use
very was we well were west western what when where which while who whose will with within won work world would year years you your eastern
american british german french italian canadian australian`.split(/\s+/));

const wordsOf = (text) => (text.toLowerCase().match(/\p{L}[\p{L}’'-]*\p{L}/gu) || []).filter((w) => w.length > 2 && !COMMON.has(w));

/** @returns {Map<number, string[]>} up to `count` words for each cluster label above 0 */
export function typicalWords(texts, labels, count = 4) {
    const inCluster = new Map(), everywhere = new Map();
    let total = 0;
    texts.forEach((text, i) => {
        if (!inCluster.has(labels[i])) inCluster.set(labels[i], new Map());
        const counts = inCluster.get(labels[i]);
        for (const word of new Set(wordsOf(text))) { // count each word once per text
            counts.set(word, (counts.get(word) || 0) + 1);
            everywhere.set(word, (everywhere.get(word) || 0) + 1);
            total++;
        }
    });
    const average = total / inCluster.size;
    const result = new Map();
    for (const [label, counts] of inCluster) {
        if (label < 1) continue;
        result.set(label, [...counts]
            .filter(([, c]) => c > 1)
            .map(([word, c]) => [word, c * Math.log(1 + average / everywhere.get(word))])
            .sort((a, b) => b[1] - a[1]).slice(0, count).map(([word]) => word));
    }
    return result;
}
