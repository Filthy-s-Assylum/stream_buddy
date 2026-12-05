/*
 * Ownership shim for running PostgreSQL inside an Android/PRoot container.
 *
 * In this environment chown() is faked by PRoot, so every file appears owned by
 * uid 0 even after `chown`. PostgreSQL refuses to start as root and refuses a
 * data directory whose owner does not match geteuid(). This preload pretends
 * the process runs as uid 60001 and reports that uid for every stat() result,
 * which lets initdb/postgres pass their ownership checks.
 *
 * Build:
 *   gcc -shared -fPIC -ldl -o /tmp/opencode/pg-noroot.so scripts/pg-noroot.c
 *
 * This is only needed on Android/PRoot. Normal Linux/macOS hosts do not need it.
 */
#define _GNU_SOURCE
#include <sys/types.h>
#include <sys/stat.h>
#include <pwd.h>
#include <grp.h>
#include <string.h>
#include <dlfcn.h>
#include <unistd.h>

static struct passwd pw;
static char pw_name[] = "postgres";
static char pw_passwd[] = "x";
static char pw_gecos[] = "PostgreSQL";
static char pw_dir[] = "/var/lib/postgresql";
static char pw_shell[] = "/bin/bash";

static struct passwd *fill_pw(void) {
    pw.pw_name = pw_name;
    pw.pw_passwd = pw_passwd;
    pw.pw_uid = 60001;
    pw.pw_gid = 60000;
    pw.pw_gecos = pw_gecos;
    pw.pw_dir = pw_dir;
    pw.pw_shell = pw_shell;
    return &pw;
}

uid_t geteuid(void) { return 60001; }
uid_t getuid(void) { return 60001; }
gid_t getegid(void) { return 60000; }
gid_t getgid(void) { return 60000; }
int getresuid(uid_t *r, uid_t *e, uid_t *s) { if (r) *r = 60001; if (e) *e = 60001; if (s) *s = 60001; return 0; }
int getresgid(gid_t *r, gid_t *e, gid_t *s) { if (r) *r = 60000; if (e) *e = 60000; if (s) *s = 60000; return 0; }

struct passwd *getpwuid(uid_t uid) { (void)uid; return fill_pw(); }
struct passwd *getpwnam(const char *name) { (void)name; return fill_pw(); }
int initgroups(const char *user, gid_t group) { (void)user; (void)group; return 0; }

static void fix(struct stat *st) {
    if (!st) return;
    st->st_uid = 60001;
    st->st_gid = 60000;
}

int stat(const char *p, struct stat *b) {
    static int (*real)(const char *, struct stat *);
    if (!real) real = dlsym(RTLD_NEXT, "stat");
    int rc = real(p, b);
    if (rc == 0) fix(b);
    return rc;
}

int lstat(const char *p, struct stat *b) {
    static int (*real)(const char *, struct stat *);
    if (!real) real = dlsym(RTLD_NEXT, "lstat");
    int rc = real(p, b);
    if (rc == 0) fix(b);
    return rc;
}

int fstat(int fd, struct stat *b) {
    static int (*real)(int, struct stat *);
    if (!real) real = dlsym(RTLD_NEXT, "fstat");
    int rc = real(fd, b);
    if (rc == 0) fix(b);
    return rc;
}

int fstatat(int dirfd, const char *p, struct stat *b, int flags) {
    static int (*real)(int, const char *, struct stat *, int);
    if (!real) real = dlsym(RTLD_NEXT, "fstatat");
    int rc = real(dirfd, p, b, flags);
    if (rc == 0) fix(b);
    return rc;
}
