/**
 * Takes the upstream project's name out of the two libraries the web app bundles from npm (the API client and the SDK),
 * so nothing in what Khylo ships carries it. Each file lists exactly what it changes. If a library update moves or renames
 * one of these, the build stops here and says which, instead of quietly shipping the old name again.
 * The production build then checks every file it writes (see khylo-names-check-plugin.js).
 *
 * The name itself is never written in our source (the public copy is checked for it): it is read from the npm scope the
 * SDK was published under (its package.json says "@<name>/sdk").
 */
const fs = require('fs');
const path = require('path');

const WEB = path.resolve(__dirname, '..');

const upstreamName = (() => {
    const sdk = JSON.parse(fs.readFileSync(path.join(WEB, 'node_modules/@khylo/sdk/package.json'), 'utf8'));
    const scope = /^@([a-z0-9-]+)\/sdk$/.exec(sdk.name ?? '');
    if (!scope || scope[1] === 'khylo') {
        throw new Error(`khylo-names-loader: can't tell the upstream name from the SDK's package name "${sdk.name}". Look at it again.`);
    }
    return scope[1];
})();

/** Matches the upstream name anywhere, any letter case. */
const upstream = flags => new RegExp(upstreamName, flags);

/** Keeps the capital letter where the original had one. */
const toKhylo = match => (match[0] === match[0].toUpperCase() ? 'Khylo' : 'khylo');

/** The name as a whole word, as the SDK uses it for its own field and parameter. */
const asWord = source => source.replace(new RegExp(`\\b${upstreamName}\\b`, 'g'), 'khylo');

/**
 * The library's own notice comment points at a file next to it that isn't shipped. Put that notice itself in the bundle
 * instead, so it still reaches the license file the build writes.
 */
const inlineLicenseNotice = (source, file) => {
    const pointer = /\/\*! For license information please see (\S+?\.LICENSE\.txt) \*\//;
    const found = source.match(pointer);
    if (!found) return null;
    const notice = fs.readFileSync(path.join(path.dirname(file), found[1]), 'utf8').trim();
    return source.replace(pointer, () => notice);
};

const FILES = [
    {
        // The package's main file (its file name carries the upstream name)
        file: require.resolve('khylo-apiclient', { paths: [ WEB ] }),
        steps: [
            inlineLicenseNotice,
            // The default key for saved sign-ins (the app passes its own), the global name and the source map name
            source => source.replace(upstream('gi'), toKhylo)
        ]
    },
    {
        file: path.join(WEB, 'node_modules/@khylo/sdk/lib/discovery/recommended-server-discovery.js'),
        steps: [
            // The name a server reports about itself: Khylo's server says "Khylo"
            source => source.replace(/const PRODUCT_NAME = '[^']*';/, 'const PRODUCT_NAME = \'Khylo\';'),
            asWord
        ]
    },
    {
        file: path.join(WEB, 'node_modules/@khylo/sdk/lib/discovery/discovery-service.js'),
        steps: [ asWord ]
    }
];

// Windows paths can differ in letter case between webpack and here
const pathKey = file => (process.platform === 'win32' ? path.resolve(file).toLowerCase() : path.resolve(file));

const FILES_BY_PATH = new Map(FILES.map(entry => [pathKey(entry.file), entry]));

module.exports = function khyloNamesLoader(source) {
    const entry = FILES_BY_PATH.get(pathKey(this.resourcePath));
    if (!entry) return source;

    const shortName = path.relative(WEB, entry.file);
    let result = source;
    entry.steps.forEach((step, index) => {
        const next = step(result, this.resourcePath);
        if (next === null || next === result) {
            throw new Error(`khylo-names-loader: step ${index + 1} found nothing to change in ${shortName}. The library has changed: look at it again.`);
        }
        result = next;
    });

    if (upstream('i').test(result)) {
        throw new Error(`khylo-names-loader: ${shortName} still has the upstream name after its changes.`);
    }
    return result;
};

/** The files this loader changes, for the webpack rule. */
module.exports.files = FILES.map(entry => entry.file);

/** The upstream project's name, for the check on the finished build. */
module.exports.upstreamName = upstreamName;
