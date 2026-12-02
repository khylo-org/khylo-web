import { describe, expect, it } from 'vitest';

import { describeGuide, describeTuner, sourceHost } from './liveTvSummary';

describe('sourceHost', () => {
    it('shows only the host, never the login inside an IPTV link', () => {
        const host = sourceHost('http://provider.example:8080/get.php?username=someone&p=hidden&type=m3u_plus');
        expect(host).toBe('provider.example');
        expect(sourceHost('https://someone:hidden@provider.example/list.m3u')).toBe('provider.example');
    });

    it('has nothing to show for a file on the server or an empty address', () => {
        expect(sourceHost('C:\\ProgramData\\Khylo\\data\\guide.xml')).toBeNull();
        expect(sourceHost('/var/lib/khylo/guide.xml')).toBeNull();
        expect(sourceHost('')).toBeNull();
        expect(sourceHost(null)).toBeNull();
    });
});

describe('describeTuner', () => {
    it('says where an IPTV playlist comes from and what was picked', () => {
        const line = describeTuner({
            Type: 'm3u',
            Url: 'http://provider.example/get.php?username=someone&p=hidden',
            IncludedGroups: [ 'News', 'Sports' ],
            IncludedChannels: ['42']
        });
        expect(line).toBe('IPTV playlist from provider.example · 2 groups and 1 channel picked');
        expect(line).not.toContain('hidden');
    });

    it('names a playlist file and a tuner', () => {
        expect(describeTuner({ Type: 'm3u', Url: '/var/lib/khylo/list.m3u' })).toBe('IPTV playlist file');
        expect(describeTuner({ Type: 'hdhomerun', FriendlyName: 'HDHomeRun FLEX 4K' })).toBe('HDHomeRun FLEX 4K');
        expect(describeTuner({ Type: 'hdhomerun' })).toBe('HDHomeRun tuner');
    });
});

describe('describeGuide', () => {
    it('says where the guide comes from, never its full address', () => {
        expect(describeGuide({ Type: 'xmltv', Path: 'http://epg.example/xmltv.php?username=someone&p=hidden' })).toBe('Program guide from epg.example');
        expect(describeGuide({ Type: 'xmltv', Path: 'C:\\ProgramData\\Khylo\\data\\livetv\\guide.xml' })).toBe('Program guide file');
        expect(describeGuide({ Type: 'schedulesdirect' })).toBe('Program guide from Schedules Direct');
    });
});
