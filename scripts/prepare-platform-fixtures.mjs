import {installedRoot} from './evaluation-config.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
const pkg=installedRoot()
const {renderStringResources,encodeText}=await import(pathToFileURL(path.join(pkg,'skills/write-with-voice/scripts/core.mjs')))
const version=JSON.parse(fs.readFileSync(path.join(pkg,'package.json'))).version
const results=JSON.parse(fs.readFileSync(`.local/ui-live-${version}/results.json`))
if(!results.length||results.some(r=>r.version!==version||r.result?.status!=='delivered'))throw new Error('Platform fixtures require successful UI results for the installed version')
const strings={...results[0].result.strings,edge:'  A&B <tag> "quote" \'single\' \\path\n👨‍👩‍👧‍👦  ',at:'@mention',question:'?question'}
const root=path.resolve('.local/platform-fixtures')
const save=(file,value)=>{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,value)}
save(path.join(root,'expected.json'),JSON.stringify(strings,null,2))
const ios=path.join(root,'ios','WritingFixture.app')
save(path.join(ios,'Localizable.strings'),renderStringResources(strings,{format:'ios-strings'}))
save(path.join(ios,'expected.json'),JSON.stringify(strings))
save(path.join(root,'ios','Main.swift'),fs.readFileSync('scripts/platform-fixtures/Main.swift'))
save(path.join(ios,'Info.plist'),`<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>dev.writing.fixture</string><key>CFBundleName</key><string>WritingFixture</string><key>CFBundleExecutable</key><string>WritingFixture</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleVersion</key><string>1</string><key>CFBundleShortVersionString</key><string>1.0</string><key>LSRequiresIPhoneOS</key><true/><key>UILaunchScreen</key><dict/></dict></plist>`)
const android=path.join(root,'android')
save(path.join(android,'settings.gradle.kts'),`pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }\ndependencyResolutionManagement { repositories { google(); mavenCentral() } }\nrootProject.name="WritingFixture"\ninclude(":app")\n`)
save(path.join(android,'build.gradle.kts'),`plugins { id("com.android.application") version "8.9.1" apply false; id("org.jetbrains.kotlin.android") version "2.1.20" apply false; id("org.jetbrains.kotlin.plugin.compose") version "2.1.20" apply false }\n`)
save(path.join(android,'gradle.properties'),'android.useAndroidX=true\norg.gradle.jvmargs=-Xmx2g\n')
if(process.env.ANDROID_HOME)save(path.join(android,'local.properties'),'sdk.dir='+process.env.ANDROID_HOME.replaceAll('\\','/').replaceAll(':','\\:')+'\n')
save(path.join(android,'app/build.gradle.kts'),`plugins { id("com.android.application"); id("org.jetbrains.kotlin.android"); id("org.jetbrains.kotlin.plugin.compose") }\nandroid { namespace="dev.writing.fixture"; compileSdk=35; defaultConfig { applicationId="dev.writing.fixture"; minSdk=26; targetSdk=35; versionCode=1; versionName="1" }; buildFeatures { compose=true }; compileOptions { sourceCompatibility=JavaVersion.VERSION_17; targetCompatibility=JavaVersion.VERSION_17 }; kotlinOptions { jvmTarget="17" } }\ndependencies { implementation("androidx.activity:activity-compose:1.10.1"); implementation("androidx.compose.material3:material3:1.3.2") }\n`)
const main=path.join(android,'app/src/main')
save(path.join(main,'AndroidManifest.xml'),`<manifest xmlns:android="http://schemas.android.com/apk/res/android"><application android:theme="@android:style/Theme.Material.Light.NoActionBar" android:label="WritingFixture"><activity android:name=".MainActivity" android:exported="true"><intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter></activity></application></manifest>`)
save(path.join(main,'res/values/strings.xml'),renderStringResources({...strings,plural_one:strings.one,plural_other:strings.other},{format:'android-xml',pluralGroups:{selected_files:{one:'plural_one',other:'plural_other'}}}))
save(path.join(main,'res/layout/main.xml'),`<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android" android:id="@+id/root" android:layout_width="match_parent" android:layout_height="match_parent" android:orientation="vertical" android:padding="24dp"><TextView android:id="@+id/label" android:layout_width="match_parent" android:layout_height="wrap_content" android:text="@string/empty" android:textSize="20sp"/></LinearLayout>`)
save(path.join(main,'assets/expected.json'),JSON.stringify(strings))
save(path.join(main,'java/dev/writing/fixture/MainActivity.kt'),fs.readFileSync('scripts/platform-fixtures/MainActivity.kt'))
const json=JSON.stringify(strings).replaceAll('<','\\u003c')
save(path.join(root,'web/index.html'),`<!doctype html><html lang="ko"><meta charset="utf-8"><title>문구 전달 검사</title><style>body{font:18px system-ui;margin:30px;max-width:680px}section{margin:18px 0}code{font-size:12px;color:#666}</style><body><h1>문구 전달 검사</h1><div id="copy"></div><script>const strings=${json};for(const [key,text] of Object.entries(strings)){const section=document.createElement('section');const name=document.createElement('code');name.textContent=key;const p=document.createElement('p');p.id=key;p.textContent=text;section.append(name,p);document.getElementById('copy').append(section)}window.fixturePassed=Object.entries(strings).every(([key,text])=>document.getElementById(key).textContent===text)&&!document.querySelector('tag');document.body.dataset.passed=String(window.fixturePassed)</script></body></html>`)
console.log('Generated isolated platform fixtures from installed package '+version)
