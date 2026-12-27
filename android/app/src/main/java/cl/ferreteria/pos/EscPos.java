package cl.ferreteria.pos;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.regex.*;
final class EscPos {
 static byte[] encode(String text,boolean cut,int copies)throws IOException{
  ByteArrayOutputStream b=new ByteArrayOutputStream();
  String ascii=java.text.Normalizer.normalize(text,java.text.Normalizer.Form.NFD).replaceAll("\\p{M}","").replaceAll("[^\\x20-\\x7E\\n]","?");
  Matcher match=Pattern.compile("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}").matcher(ascii);
  byte[] qr=match.find()?match.group().getBytes(StandardCharsets.US_ASCII):null;
  for(int i=0;i<copies;i++){
   b.write(new byte[]{27,64});b.write(ascii.getBytes(StandardCharsets.US_ASCII));b.write(10);
   if(qr!=null){
    b.write(new byte[]{29,40,107,4,0,49,65,50,0}); // QR model 2
    b.write(new byte[]{29,40,107,3,0,49,67,4}); // module size
    b.write(new byte[]{29,40,107,3,0,49,69,49}); // error correction M
    int n=qr.length+3;
    b.write(new byte[]{29,40,107,(byte)(n&255),(byte)(n>>8),49,80,48});b.write(qr);
    b.write(new byte[]{29,40,107,3,0,49,81,48});
   }
   b.write(new byte[]{10,10,10});if(cut)b.write(new byte[]{29,86,0});
  }
  return b.toByteArray();
 }
}
