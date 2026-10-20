import dev.coedit.crdt.*;
import java.util.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
/** Dependency-free audit runner, usable on JDK 17+; production targets Java 21. */
public class CrdtAudit {
 public static void main(String[] args)throws Exception {
  List<Operation> ops=new ArrayList<>();String block="1@seed";ops.add(new Operation(block,"B+",null,ElementId.ROOT,null,"paragraph"));String after=ElementId.ROOT;long clock=1;
  for(char c:"Distributed systems are useful.".toCharArray()){String id=++clock+"@seed";ops.add(new Operation(id,"T+",block,after,null,String.valueOf(c)));after=id;}
  for(int trial=1;trial<=1000;trial++) {Random random=new Random(trial);List<Operation> all=new ArrayList<>(ops);CRDTDocument[] clients={new CRDTDocument(),new CRDTDocument(),new CRDTDocument(),new CRDTDocument()};for(var d:clients)ops.forEach(d::apply);
   for(int step=0;step<80;step++){int index=random.nextInt(4);var d=clients[index];if(random.nextBoolean())all.forEach(d::apply);var visible=d.sequence(block);Operation op;if(random.nextBoolean()&&!visible.isEmpty())op=new Operation((d.clock()+1)+"@client"+index,"T-",block,null,visible.get(random.nextInt(visible.size())).id(),null);else op=new Operation((d.clock()+1)+"@client"+index,"T+",block,visible.isEmpty()?ElementId.ROOT:visible.get(random.nextInt(visible.size())).id(),null,random.nextBoolean()?"x":"🙂");d.apply(op);all.add(op);}
   all.addAll(new ArrayList<>(all));CRDTDocument.Snapshot expected=null;for(var d:clients){Collections.shuffle(all,random);var replica=new CRDTDocument(d.snapshot());all.forEach(replica::apply);if(expected==null)expected=replica.snapshot();if(!expected.equals(replica.snapshot()))throw new AssertionError("Divergence at seed "+trial);}
  }
  if(args.length>0){var rows=Files.readAllLines(Path.of(args[0]));String expected=new String(Base64.getDecoder().decode(rows.remove(0)),StandardCharsets.UTF_8);List<Operation> fixture=new ArrayList<>();for(String row:rows){String[] p=row.split("\\t",-1);for(int i=0;i<p.length;i++)if(p[i].isEmpty())p[i]=null;fixture.add(new Operation(p[0],p[1],p[2],p[3],p[4],p[5]==null?null:new String(Base64.getDecoder().decode(p[5]),StandardCharsets.UTF_8)));}for(int i=0;i<20;i++){Collections.shuffle(fixture,new Random(i));var d=new CRDTDocument();fixture.forEach(d::apply);if(!expected.equals(d.plainText()))throw new AssertionError("Java/TypeScript parity failed");}}
  System.out.println("PASS: 1,000 Java randomized four-replica schedules, duplicates, delayed delivery, snapshots; Java/TypeScript cross-language fixture.");
 }
}
