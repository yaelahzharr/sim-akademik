/* Konfigurasi akun SimAkademik.
   Kata sandi TIDAK disimpan sebagai teks biasa — hanya hash SHA-256 (hex).
   Menambah akun: hitung hash SHA-256 dari kata sandi, lalu tambahkan baris baru.
   Contoh (terminal):  printf 'katapandi' | sha256sum
*/
window.AUTH_USERS = [
  { username: "admin", sha256: "2d69c94d6b6ac7e6d3e3ffb45dd408bd634b434a2003cf55658c81f5662ce823" }
];
