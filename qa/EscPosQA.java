package cl.ferreteria.pos;
import java.nio.charset.StandardCharsets;
public class EscPosQA {
 public static void main(String[] args)throws Exception{
  byte[] d=EscPos.encode("AURIS\n00000000-0000-4000-8000-000000000001",true,2);
  String s=new String(d,StandardCharsets.ISO_8859_1);
  if(s.split("AURIS",-1).length!=3||!s.contains("\u001d(k\u0003\u00001Q0")||s.split("\u001dV\u0000",-1).length!=3)throw new AssertionError("ESC/POS incorrecto");
  System.out.println("ESC/POS: QR nativo, dos copias y corte OK");
 }
}
