// termdeck – Prozessliste für macOS als JSON: Vorfahren, Startbefehl, Arbeitsordner, offene Ports und Ausgabedateien.
// Aus der Umgebung fremder Prozesse werden nur die beiden Kennungen von Claude Code gelesen, sonst nichts.
#include <arpa/inet.h>
#include <libproc.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/resource.h>
#include <sys/sysctl.h>
#include <unistd.h>

static void str(const char *s) {
  putchar('"');
  for (const unsigned char *p = (const unsigned char *)s; *p; p++) {
    if (*p == '"' || *p == '\\') { putchar('\\'); putchar(*p); } else if (*p < 32) printf("\\u%04x", *p); else putchar(*p);
  }
  putchar('"');
}

static char *buf; static int argmax;

static void args(pid_t pid) {
  int mib[3] = { CTL_KERN, KERN_PROCARGS2, pid }; size_t n = argmax;
  printf(",\"argv\":[");
  if (sysctl(mib, 3, buf, &n, NULL, 0) || n < sizeof(int)) { printf("]"); return; }
  int argc; memcpy(&argc, buf, sizeof argc);
  char *p = buf + sizeof argc, *e = buf + n - 1; *e = 0;
  p += strlen(p); while (p < e && !*p) p++;
  for (int i = 0; i < argc && p < e; i++) { if (i) putchar(','); str(p); p += strlen(p) + 1; }
  putchar(']');
  for (; p < e; p += strlen(p) + 1) {
    if (!strncmp(p, "CLAUDE_CODE_SESSION_ID=", 23)) { printf(",\"sid\":"); str(p + 23); }
    else if (!strncmp(p, "CLAUDE_PID=", 11)) printf(",\"cpid\":%d", atoi(p + 11));
  }
}

static void files(pid_t pid) {
  int n = proc_pidinfo(pid, PROC_PIDLISTFDS, 0, NULL, 0); if (n <= 0) return;
  struct proc_fdinfo *f = malloc(n + 512); n = proc_pidinfo(pid, PROC_PIDLISTFDS, 0, f, n + 512) / (int)sizeof *f;
  int first = 1; printf(",\"ports\":[");
  for (int i = 0; i < n; i++) if (f[i].proc_fdtype == PROX_FDTYPE_SOCKET) {
    struct socket_fdinfo s; if (proc_pidfdinfo(pid, f[i].proc_fd, PROC_PIDFDSOCKETINFO, &s, sizeof s) < (int)sizeof s) continue;
    if (s.psi.soi_kind != SOCKINFO_TCP || s.psi.soi_proto.pri_tcp.tcpsi_state != TSI_S_LISTEN) continue;
    struct in_sockinfo *q = &s.psi.soi_proto.pri_tcp.tcpsi_ini; char h[INET6_ADDRSTRLEN] = "";
    if (q->insi_vflag & INI_IPV4) inet_ntop(AF_INET, &q->insi_laddr.ina_46.i46a_addr4, h, sizeof h); else inet_ntop(AF_INET6, &q->insi_laddr.ina_6, h, sizeof h);
    printf("%s[\"%llx\",\"%s\",%d]", first ? "" : ",", (unsigned long long)s.psi.soi_so, h, ntohs((unsigned short)q->insi_lport)); first = 0;
  }
  first = 1; printf("],\"files\":[");
  for (int i = 0; i < n; i++) if (f[i].proc_fdtype == PROX_FDTYPE_VNODE) {
    struct vnode_fdinfowithpath v; if (proc_pidfdinfo(pid, f[i].proc_fd, PROC_PIDFDVNODEPATHINFO, &v, sizeof v) < (int)sizeof v || !*v.pvip.vip_path) continue;
    size_t l = strlen(v.pvip.vip_path); int out = f[i].proc_fd == 1 || f[i].proc_fd == 2;
    if (!out && !(l > 6 && !strcmp(v.pvip.vip_path + l - 6, ".jsonl"))) continue;
    printf("%s[%d,", first ? "" : ",", f[i].proc_fd); str(v.pvip.vip_path); putchar(']'); first = 0;
  }
  putchar(']'); free(f);
}

int main(void) {
  int mib[2] = { CTL_KERN, KERN_ARGMAX }; size_t z = sizeof argmax; sysctl(mib, 2, &argmax, &z, NULL, 0); buf = malloc(argmax + 1);
  int free_ = 100; z = sizeof free_; sysctlbyname("kern.memorystatus_level", &free_, &z, NULL, 0);
  int n = proc_listallpids(NULL, 0) + 64; pid_t *l = malloc(n * sizeof *l); n = proc_listallpids(l, n * (int)sizeof *l);
  uid_t me = getuid(); pid_t self = getpid(); int first = 1; printf("{\"frei\":%d,\"list\":[", free_);
  for (int i = 0; i < n; i++) {
    struct proc_bsdinfo b; if (l[i] <= 0 || l[i] == self || proc_pidinfo(l[i], PROC_PIDTBSDINFO, 0, &b, sizeof b) < (int)sizeof b) continue;
    char path[PROC_PIDPATHINFO_MAXSIZE] = ""; proc_pidpath(l[i], path, sizeof path);
    printf("%s{\"pid\":%d,\"ppid\":%d,\"start\":%llu,\"us\":%llu,\"z\":%d,\"path\":", first ? "" : ",", l[i], b.pbi_ppid, b.pbi_start_tvsec, b.pbi_start_tvusec, b.pbi_status == 5); first = 0;
    str(*path ? path : b.pbi_name);
    if (b.pbi_uid == me) {
      args(l[i]); struct proc_vnodepathinfo v; if (proc_pidinfo(l[i], PROC_PIDVNODEPATHINFO, 0, &v, sizeof v) == sizeof v) { printf(",\"cwd\":"); str(v.pvi_cdir.vip_path); }
      struct rusage_info_v2 r; if (!proc_pid_rusage(l[i], RUSAGE_INFO_V2, (rusage_info_t *)&r)) printf(",\"kb\":%llu", r.ri_phys_footprint / 1024);
      files(l[i]);
    }
    putchar('}');
  }
  printf("]}\n"); return 0;
}
