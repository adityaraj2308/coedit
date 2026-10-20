#!/usr/bin/env python3
"""Fallback compiler/unit check using an already populated Gradle artifact cache.
This does not resolve dependencies, build a Boot JAR, or replace the CI Gradle gate.
"""
import argparse
import os
from pathlib import Path
import subprocess
import zipfile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--jdk', required=True, type=Path)
parser.add_argument('--gradle-home', required=True, type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
out = root / '.verification' / 'java-cache'
out.mkdir(parents=True, exist_ok=True)
cache = args.gradle_home.resolve() / 'caches/modules-2/files-2.1'
jars = []
for path in cache.rglob('*.jar'):
    with zipfile.ZipFile(path) as jar:
        if jar.testzip() is not None:
            raise RuntimeError(f'Corrupt dependency: {path.name}')
    jars.append(str(path))
if not jars:
    raise RuntimeError('No cached dependencies; run the normal Gradle build first.')
classpath = os.pathsep.join([str(out), str(root / 'backend/coedit-app/src/test/resources'), *jars])
env = os.environ.copy()
env['JAVA_HOME'] = str(args.jdk.resolve())
env['LD_LIBRARY_PATH'] = str(args.jdk.resolve() / 'lib')
java = str(args.jdk.resolve() / 'bin' / ('java.exe' if os.name == 'nt' else 'java'))
javac = str(args.jdk.resolve() / 'bin' / ('javac.exe' if os.name == 'nt' else 'javac'))
sources = [str(p) for p in (root / 'backend').rglob('*.java') if 'build' not in p.parts]
argfile = out / 'javac.args'
argfile.write_text('\n'.join('"' + a.replace('\\', '\\\\') + '"' for a in ['--release', '21', '-parameters', '-cp', classpath, '-d', str(out), *sources]))
subprocess.run([javac, '@' + str(argfile)], env=env, check=True)
print(f'Compiled {len(sources)} main/test source files', flush=True)
runner = out / 'CachedUnitRunner.java'
runner.write_text('''
import org.junit.platform.launcher.core.*;
import org.junit.platform.launcher.listeners.*;
import static org.junit.platform.engine.discovery.DiscoverySelectors.*;
public class CachedUnitRunner {
 public static void main(String[] args) {
  var request=LauncherDiscoveryRequestBuilder.request().selectors(selectClass("dev.coedit.AccountSecurityTest"),selectClass("dev.coedit.AccountLifecycleTest"),selectClass("dev.coedit.GuardFilterTest"),selectClass("dev.coedit.crdt.ConvergenceTest")).build();
  var listener=new SummaryGeneratingListener();var launcher=LauncherFactory.create();launcher.registerTestExecutionListeners(listener);launcher.execute(request);
  listener.getSummary().printTo(new java.io.PrintWriter(System.out));listener.getSummary().printFailuresTo(new java.io.PrintWriter(System.out));
  if(listener.getSummary().getTestsFailedCount()>0 || listener.getSummary().getTestsSucceededCount()==0)System.exit(1);
 }
}
''')
subprocess.run([javac, '-cp', classpath, '-d', str(out), str(runner)], env=env, check=True)
subprocess.run([java, '-cp', classpath, 'CachedUnitRunner'], env=env, check=True)
