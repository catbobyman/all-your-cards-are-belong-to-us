#include <Accelerate/Accelerate.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
typedef struct{int c,h,w;float*d;}T; static T R[600]; static float*W;
static T mk(int c,int h,int w){T t={c,h,w,malloc(sizeof(float)*(size_t)c*h*w)};return t;}
static void set(int i,T t){free(R[i].d);R[i]=t;}
static T conv(T x,int co,int k,int s,int p,int g,int act,float*w){
 int H=(x.h+2*p-k)/s+1,Wd=(x.w+2*p-k)/s+1,n=H*Wd,ci=x.c/g,cg=co/g;T o=mk(co,H,Wd);float*b=w+(size_t)co*ci*k*k,*col=malloc(sizeof(float)*(size_t)ci*k*k*n);
 for(int q=0;q<g;q++){float*c=col;for(int a=0;a<ci;a++){float*xx=x.d+(size_t)(q*ci+a)*x.h*x.w;for(int i=0;i<k;i++)for(int j=0;j<k;j++)for(int y=0;y<H;y++){int yy=y*s-p+i;for(int z=0;z<Wd;z++){int zz=z*s-p+j;*c++=(yy<0||yy>=x.h||zz<0||zz>=x.w)?0:xx[yy*x.w+zz];}}}
  cblas_sgemm(CblasRowMajor,CblasNoTrans,CblasNoTrans,cg,n,ci*k*k,1,w+(size_t)q*cg*ci*k*k,ci*k*k,col,n,0,o.d+(size_t)q*cg*n,n);}
 free(col);for(int a=0;a<co;a++){float*v=o.d+(size_t)a*n;for(int i=0;i<n;i++){float t=v[i]+b[a];v[i]=act?t/(1+expf(-t)):t;}}return o;}
int main(int ac,char**av){ // prog weights size conf rot(0..3) x y w h files...   (w=0:整张)
 FILE*f=fopen(av[2],"rb");fseek(f,0,2);long L=ftell(f);rewind(f);W=malloc(L);fread(W,1,L,f);fclose(f);
 int S=atoi(av[3]);float th=atof(av[4]);int rot=atoi(av[5]),X=atoi(av[6]),Y=atoi(av[7]),CW=atoi(av[8]),CH=atoi(av[9]);static char prog[1<<17];f=fopen(av[1],"r");fread(prog,1,sizeof prog-1,f);fclose(f);
 for(int fi=10;fi<ac;fi++){f=fopen(av[fi],"rb");unsigned char hd[54];fread(hd,1,54,f);int off=*(int*)(hd+10),iw=*(int*)(hd+18),ih=*(int*)(hd+22),bpp=*(short*)(hd+28)/8,flip=ih>0;ih=abs(ih);int st=(iw*bpp+3)/4*4;unsigned char*im=malloc((size_t)st*ih);fseek(f,off,0);fread(im,1,(size_t)st*ih,f);fclose(f);
  int x0=CW?X:0,y0=CW?Y:0,cw=CW?CW:iw,ch=CW?CH:ih,rw=rot&1?ch:cw,rh=rot&1?cw:ch;float r=fminf((float)S/rw,(float)S/rh);int nw=lroundf(rw*r),nh=lroundf(rh*r),px=(S-nw)/2,py=(S-nh)/2;
  T in=mk(3,S,S);for(size_t i=0;i<(size_t)3*S*S;i++)in.d[i]=114/255.f;
  for(int y=0;y<nh;y++)for(int x=0;x<nw;x++){float u=(x+.5f)/nw*rw-.5f,v=(y+.5f)/nh*rh-.5f,a,b;if(rot==0){a=u;b=v;}else if(rot==1){a=v;b=ch-1-u;}else if(rot==2){a=cw-1-u;b=ch-1-v;}else{a=cw-1-v;b=u;}
   a=fmaxf(0,fminf(cw-1,a));b=fmaxf(0,fminf(ch-1,b));int ai=a,bi=b,a2=ai+1<cw?ai+1:ai,b2=bi+1<ch?bi+1:bi;float fa=a-ai,fb=b-bi;
   #define PX(p,q,c) im[(size_t)(flip?ih-1-(q+y0):(q+y0))*st+(p+x0)*bpp+2-c]
   for(int c=0;c<3;c++)in.d[((size_t)c*S+y+py)*S+x+px]=((PX(ai,bi,c)*(1-fa)+PX(a2,bi,c)*fa)*(1-fb)+(PX(ai,b2,c)*(1-fa)+PX(a2,b2,c)*fa)*fb)/255.f;}
  free(im);set(0,in);char*nm=strrchr(av[fi],'/');nm=nm?nm+1:av[fi];printf("{\"f\":\"%s\",\"d\":[",nm);int first=1;
  for(char*l=prog;*l;){char*e=strchr(l,'\n'),op[16];int k;sscanf(l,"%s%n",op,&k);double a[16];int n=0;char*q=l+k;while(q<e){a[n++]=strtod(q,&q);while(*q==' ')q++;}
   #define I(i) ((int)a[i])
   if(!strcmp(op,"conv"))set(I(0),conv(R[I(1)],I(3),I(4),I(5),I(6),I(7),I(8),W+(size_t)a[9]));
   else if(!strcmp(op,"cat")){int c=0;for(int i=0;i<I(1);i++)c+=R[I(2+i)].c;T b=R[I(2)],o=mk(c,b.h,b.w);float*p=o.d;for(int i=0;i<I(1);i++){T t=R[I(2+i)];size_t z=(size_t)t.c*t.h*t.w;memcpy(p,t.d,z*4);p+=z;}set(I(0),o);}
   else if(!strcmp(op,"split")){T t=R[I(2)];size_t z=(size_t)t.c/2*t.h*t.w;for(int i=0;i<2;i++){T o=mk(t.c/2,t.h,t.w);memcpy(o.d,t.d+i*z,z*4);set(I(i),o);}}
   else if(!strcmp(op,"add")){T t=R[I(1)],u=R[I(2)],o=mk(t.c,t.h,t.w);for(size_t i=0;i<(size_t)t.c*t.h*t.w;i++)o.d[i]=t.d[i]+u.d[i];set(I(0),o);}
   else if(!strcmp(op,"pool")){T t=R[I(1)],o=mk(t.c,t.h,t.w);for(int c=0;c<t.c;c++)for(int y=0;y<t.h;y++)for(int x=0;x<t.w;x++){float m=-1e9;for(int i=-2;i<3;i++)for(int j=-2;j<3;j++)if(y+i>=0&&y+i<t.h&&x+j>=0&&x+j<t.w)m=fmaxf(m,t.d[(c*t.h+y+i)*t.w+x+j]);o.d[(c*t.h+y)*t.w+x]=m;}set(I(0),o);}
   else if(!strcmp(op,"up")){T t=R[I(1)],o=mk(t.c,t.h*2,t.w*2);for(int c=0;c<t.c;c++)for(int y=0;y<o.h;y++)for(int x=0;x<o.w;x++)o.d[((size_t)c*o.h+y)*o.w+x]=t.d[((size_t)c*t.h+y/2)*t.w+x/2];set(I(0),o);}
   else if(!strcmp(op,"attn")){T t=R[I(2)];int N=t.h*t.w,hs=I(3),kd=I(4),hdm=I(5);float sc=a[6];T o=mk(hs*hdm,t.h,t.w),v=mk(hs*hdm,t.h,t.w);float*A=malloc((size_t)4*N*N);for(int h=0;h<hs;h++){float*Q=t.d+(size_t)h*(2*kd+hdm)*N,*K=Q+(size_t)kd*N,*V=K+(size_t)kd*N;cblas_sgemm(CblasRowMajor,CblasTrans,CblasNoTrans,N,N,kd,sc,Q,N,K,N,0,A,N);
     for(int i=0;i<N;i++){float m=-1e9,s=0,*z=A+(size_t)i*N;for(int j=0;j<N;j++)m=fmaxf(m,z[j]);for(int j=0;j<N;j++)s+=z[j]=expf(z[j]-m);for(int j=0;j<N;j++)z[j]/=s;}
     cblas_sgemm(CblasRowMajor,CblasNoTrans,CblasTrans,hdm,N,N,1,V,N,A,N,0,o.d+(size_t)h*hdm*N,N);memcpy(v.d+(size_t)h*hdm*N,V,(size_t)hdm*N*4);}free(A);set(I(0),o);set(I(1),v);}
   else if(!strcmp(op,"head")){T B=R[I(0)],C=R[I(1)];int N=B.h*B.w;for(int i=0;i<N;i++)for(int c=0;c<C.c;c++){float s=1/(1+expf(-C.d[(size_t)c*N+i]));if(s<th)continue;float b[4];for(int g=0;g<4;g++){float m=-1e9,z=0,u=0;for(int j=0;j<16;j++)m=fmaxf(m,B.d[(size_t)(g*16+j)*N+i]);for(int j=0;j<16;j++){float w=expf(B.d[(size_t)(g*16+j)*N+i]-m);z+=w;u+=w*j;}b[g]=u/z;}
     float cx=i%B.w+.5f,cy=i/B.w+.5f;int s8=I(2);printf("%s[%d,%.3f,%.1f,%.1f,%.1f,%.1f]",first?"":",",c,s,((cx-b[0])*s8-px)/r,((cy-b[1])*s8-py)/r,((cx+b[2])*s8-px)/r,((cy+b[3])*s8-py)/r);first=0;}}
   l=e+1;}
  printf("]}\n");fflush(stdout);}
}
