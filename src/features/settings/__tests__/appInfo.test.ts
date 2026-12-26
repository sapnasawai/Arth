/* eslint-env node */
import { APP_BUILD, APP_VERSION } from '../appInfo';

// The project has no Node type definitions (it's an app), so the two Node
// built-ins this test needs are typed by hand, as in nodeSqliteDatabase.ts.
declare const __dirname: string;
const { readFileSync } = require('fs') as {
  readFileSync(path: string, encoding: 'utf8'): string;
};
const { join } = require('path') as { join(...parts: string[]): string };

// Settings → About shows these; they must match what the stores will show.
const root = join(__dirname, '../../../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('app version shown in About', () => {
  it('matches the Android build', () => {
    const gradle = read('android/app/build.gradle');
    expect(gradle).toMatch(new RegExp(`versionName "${APP_VERSION}"`));
    expect(gradle).toMatch(new RegExp(`versionCode ${APP_BUILD}\\b`));
  });

  it('matches the iOS build', () => {
    const project = read('ios/Arth.xcodeproj/project.pbxproj');
    const versions = [...project.matchAll(/MARKETING_VERSION = ([^;]+);/g)];
    const builds = [...project.matchAll(/CURRENT_PROJECT_VERSION = ([^;]+);/g)];
    expect(versions.length).toBeGreaterThan(0);
    expect(new Set(versions.map(m => m[1]))).toEqual(new Set([APP_VERSION]));
    expect(new Set(builds.map(m => m[1]))).toEqual(new Set([APP_BUILD]));
  });
});
