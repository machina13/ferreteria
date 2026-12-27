package cl.ferreteria.pos;
import java.io.*;
import java.net.*;
import javax.net.ssl.HttpsURLConnection;
import java.nio.charset.StandardCharsets;

public final class Connection {
 public static final String LOCAL=origin(BuildConfig.AURIS_LOCAL_URL);
 public static final String ALIAS=BuildConfig.AURIS_CLOUDFLARE_ALIAS;
 private static final String PUBLIC=origin(BuildConfig.AURIS_PUBLIC_URL);
 public static final String RPC="web/dataset/call_kw/auris.ticket/operate";
 private static String origin(String value){
  URI u=URI.create(value);
  if(!"https".equals(u.getScheme())||u.getHost()==null||u.getUserInfo()!=null||u.getQuery()!=null||u.getFragment()!=null||!(u.getPath().isEmpty()||"/".equals(u.getPath())))
   throw new IllegalArgumentException("Configure una URL HTTPS de origen, sin ruta");
  return "https://"+u.getRawAuthority()+"/";
 }
 private String cached;
 private long checked;
 public static HttpsURLConnection connect(String url) throws IOException {
  HttpsURLConnection c=(HttpsURLConnection)new URL(url).openConnection();
  c.setInstanceFollowRedirects(false);c.setConnectTimeout(5000);c.setReadTimeout(12000);
  c.setUseCaches(false);
  return c;
 }
 public synchronized String resolve(String mode, boolean force) throws IOException {
  if("offline".equals(mode))throw new IOException("Offline manual");
  if("local".equals(mode))return LOCAL;
  if(!"public".equals(mode))throw new IOException("Modo desconocido");
  if(ALIAS.isEmpty())return PUBLIC;
  if(!force&&cached!=null&&System.currentTimeMillis()-checked<30000)return cached;
  HttpsURLConnection c=connect(ALIAS);
  try{
   int status=c.getResponseCode();
   if(status<300||status>=400)throw new IOException("Cloudflare no devolvió el destino");
   String location=c.getHeaderField("Location");
   if(location==null)throw new IOException("Destino no disponible");
   URI u=URI.create(location);
   String host=u.getHost();
   if(!"https".equals(u.getScheme())||u.getUserInfo()!=null||host==null||!host.matches("[a-z0-9-]+\\.trycloudflare\\.com")||(u.getPort()!=-1&&u.getPort()!=443))
    throw new IOException("Destino no autorizado");
   cached="https://"+host+"/";
   checked=System.currentTimeMillis();
   return cached;
  }finally{c.disconnect();}
 }
 public static String body(InputStream input) throws IOException {
  if(input==null)throw new IOException("Respuesta vacía");
  try(InputStream in=input; ByteArrayOutputStream out=new ByteArrayOutputStream()){
   byte[] buf=new byte[8192]; int n;
   while((n=in.read(buf))!=-1){out.write(buf,0,n);if(out.size()>20*1024*1024)throw new IOException("Respuesta demasiado grande");}
   return new String(out.toByteArray(),StandardCharsets.UTF_8);
  }
 }
}
