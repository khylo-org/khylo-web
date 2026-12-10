/**
 * Fails the production build if any file it writes still carries the upstream project's name (Khylo's rule: nothing we
 * ship carries it; see CLAUDE.md in the Khylo hub). Runs last, after minifying, so it checks exactly what ships,
 * license files included. A hit names the file and shows the text around it.
 */
const { Compilation, WebpackError } = require('webpack');

// Read from the SDK, never written here (see khylo-names-loader.js)
const { upstreamName } = require('./khylo-names-loader');

const UPSTREAM = new RegExp(upstreamName, 'i');
const TEXT_FILE = /\.(js|mjs|css|html|txt|json|map|svg|webmanifest|xml)$/i;
const PLUGIN = 'KhyloNamesCheckPlugin';

class KhyloNamesCheckPlugin {
    apply(compiler) {
        compiler.hooks.thisCompilation.tap(PLUGIN, compilation => {
            compilation.hooks.processAssets.tap({ name: PLUGIN, stage: Compilation.PROCESS_ASSETS_STAGE_REPORT }, assets => {
                for (const name of Object.keys(assets)) {
                    if (!TEXT_FILE.test(name)) continue;
                    const text = assets[name].source().toString();
                    const found = text.match(UPSTREAM);
                    if (found) {
                        const at = found.index ?? 0;
                        const around = text.slice(Math.max(0, at - 60), at + 60).replace(/\s+/g, ' ');
                        compilation.errors.push(new WebpackError(
                            `${PLUGIN}: ${name} has the upstream name in it: …${around}… Take it out where it comes from (scripts/khylo-names-loader.js for npm libraries).`
                        ));
                    }
                }
            });
        });
    }
}

module.exports = KhyloNamesCheckPlugin;
