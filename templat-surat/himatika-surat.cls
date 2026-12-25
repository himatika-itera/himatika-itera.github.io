%% himatika-surat.cls — Kelas LaTeX surat resmi HIMATIKA ITERA
%% Kompilasi: pdfLaTeX (default Overleaf). Letakkan folder assets/ di samping berkas ini.
\NeedsTeXFormat{LaTeX2e}
\ProvidesClass{himatika-surat}[2026/12/19 Surat resmi HIMATIKA ITERA]
\LoadClass[12pt,a4paper]{article}

\RequirePackage[T1]{fontenc}
\RequirePackage[utf8]{inputenc}
\RequirePackage{mathptmx}
\RequirePackage[left=2.5cm,right=2.5cm,top=2cm,bottom=2.2cm]{geometry}
\RequirePackage{graphicx,xcolor,eso-pic,array,tabularx,setspace,enumitem,textcase}
\RequirePackage[hidelinks]{hyperref}
\pagestyle{empty}
\setlength{\parindent}{0pt}
\setlength{\parskip}{0.6em}
\onehalfspacing

% ---------- Garis warna di tepi bawah halaman (kiri -> kanan: biru, merah, kuning). Ubah di sini bila perlu. ----------
\definecolor{himStripeA}{HTML}{1F4E9E}   % biru
\definecolor{himStripeB}{HTML}{D62839}   % merah
\definecolor{himStripeC}{HTML}{F9C80E}   % kuning
\newcommand{\himatikastripecolors}[3]{%
  \definecolor{himStripeA}{HTML}{#1}\definecolor{himStripeB}{HTML}{#2}\definecolor{himStripeC}{HTML}{#3}}
\newlength{\himStripeH}\setlength{\himStripeH}{0.35cm}

% ---------- Latar tiap halaman: garis warna bawah + watermark ----------
\AddToShipoutPictureBG{%
  \AtPageLowerLeft{%
    \put(0,0){\color{himStripeA}\rule{0.3334\paperwidth}{\himStripeH}}%
    \put(0.3333\paperwidth,0){\color{himStripeB}\rule{0.3334\paperwidth}{\himStripeH}}%
    \put(0.6667\paperwidth,0){\color{himStripeC}\rule{0.3333\paperwidth}{\himStripeH}}%
    \put(0.5\paperwidth,0.46\paperheight){\makebox(0,0){\includegraphics[width=11.2cm]{assets/watermark.png}}}%
  }%
}

% ---------- Kop surat ----------
\newcommand{\kopsurat}{%
  \begingroup\singlespacing\noindent
  \begin{minipage}[c]{2.1cm}\raggedright\includegraphics[height=2.15cm]{assets/logo-itera.png}\end{minipage}%
  \begin{minipage}[c]{\dimexpr\textwidth-4.2cm\relax}\centering\parskip=0pt
    {\bfseries\large HIMPUNAN MAHASISWA MATEMATIKA\\ FAKULTAS SAINS\\ INSTITUT TEKNOLOGI SUMATERA\par}\vspace{3pt}
    {\small Sekretariat : Jl Terusan Ryacudu, Way Hui, Jati Agung, Lampung\\
    Selatan Email : \href{mailto:himatika@lk.itera.ac.id}{\textcolor[HTML]{1155CC}{\underline{himatika@lk.itera.ac.id}}}\par}
  \end{minipage}%
  \begin{minipage}[c]{2.1cm}\raggedleft\includegraphics[height=2.15cm]{assets/logo-himatika.png}\end{minipage}\par
  \vspace{2pt}\noindent\rule{\textwidth}{2.2pt}\par
  \endgroup\vspace{0.4em}}

% ---------- Identitas surat ----------
\newcommand{\nomorsurat}[1]{\def\him@nomor{#1}}
\newcommand{\lampiran}[1]{\def\him@lampiran{#1}}
\newcommand{\hal}[1]{\def\him@hal{#1}}
\newcommand{\tanggalsurat}[1]{\def\him@tanggal{#1}}
\newcommand{\kotasurat}[1]{\def\him@kota{#1}}
\def\him@nomor{}\def\him@lampiran{-}\def\him@hal{}\def\him@tanggal{\today}\def\him@kota{Lampung Selatan}
\renewcommand{\contentsname}{Daftar Isi}
\newcommand{\identitassurat}{%
  \begingroup\singlespacing
  \begin{tabular}{@{}l@{\hspace{2mm}}l@{\hspace{2mm}}l@{}}
    Nomor    & : & \mbox{\him@nomor}\\
    Lampiran & : & \him@lampiran\\
    Hal      & : & \textbf{\him@hal}\\
  \end{tabular}\par\vspace{0.3em}
  \hfill \him@kota, \him@tanggal\par\endgroup}

\newenvironment{kepada}{\par\singlespacing\noindent Kepada Yth.\\\bfseries}{\par\onehalfspacing}

% ---------- Tanda tangan ----------
\newcommand{\ttd}[3]{\par\vspace{0.6em}\begingroup\singlespacing
  \hfill\begin{minipage}{6.5cm}\centering #1,\\[2.2cm]\textbf{\underline{#2}}\\ NIM. #3\end{minipage}\par\endgroup}
\newcommand{\ttdberdua}[6]{\par\vspace{0.6em}\begingroup\singlespacing
  \noindent\begin{minipage}{0.48\textwidth}\centering #1,\\[2.2cm]\textbf{\underline{#2}}\\ NIM. #3\end{minipage}\hfill
  \begin{minipage}{0.48\textwidth}\centering #4,\\[2.2cm]\textbf{\underline{#5}}\\ NIM. #6\end{minipage}\par\endgroup}


% ======================= Perintah tambahan (dipakai generator "Buat Surat") =======================
\newcommand{\judulsurat}[1]{\par\vspace{0.3em}{\centering\textbf{\underline{#1}}\par}\vspace{-0.2em}}
\newcommand{\subjudul}[1]{\par{\centering\textbf{#1}\par}\vspace{-0.2em}}
\newcommand{\nomorjudul}[1]{\par{\centering\textbf{NOMOR : #1}\par}\vspace{-0.2em}}

% Daftar "label : isi"
\newenvironment{daftarkv}[1][0cm]{\par\singlespacing\noindent\hspace*{#1}\begin{tabular}[t]{@{}l@{\hspace{2mm}}l@{\hspace{2mm}}p{0.58\textwidth}@{}}}{\end{tabular}\par\onehalfspacing}
\newcommand{\kv}[2]{#1 & : & #2\\}

% Butir bertingkat (Menimbang/Mengingat/...): \begin{butir}{Menimbang} \bt{...} \bt{...} \end{butir}
\newcounter{himb}
\newenvironment{butir}[1]{\par\singlespacing\setcounter{himb}{0}\def\himbutirjudul{#1}%
  \begin{list}{}{\setlength{\leftmargin}{4.5cm}\setlength{\labelwidth}{4.5cm}\setlength{\labelsep}{0pt}%
    \setlength{\itemsep}{2pt}\setlength{\topsep}{0pt}\setlength{\parsep}{0pt}\setlength{\partopsep}{0pt}}}%
  {\end{list}\par\onehalfspacing}
\newcommand{\bt}[1]{\stepcounter{himb}\item[{\ifnum\value{himb}=1\makebox[3.4cm][l]{\himbutirjudul}\makebox[0.4cm][l]{:}\else\makebox[3.8cm][l]{}\fi\makebox[0.7cm][l]{\alph{himb}.}}]#1}

% Diktum keputusan: \diktum{KESATU}{isi}
\newcommand{\diktum}[2]{\par\singlespacing\noindent\makebox[3.4cm][l]{\textbf{#1}}\makebox[0.4cm][l]{:}\begin{minipage}[t]{\dimexpr\textwidth-3.8cm\relax}#2\end{minipage}\par\onehalfspacing}

% Tabel garis penuh
\newcommand{\tabelsurat}[2]{\par\singlespacing\noindent\renewcommand{\arraystretch}{1.25}\begin{tabularx}{\textwidth}{#1}\hline #2\end{tabularx}\renewcommand{\arraystretch}{1}\par\onehalfspacing}

% Tanda tangan: \ttdkol{jabatan}{nama}{nim} (nim boleh kosong); \baristtd{kolom1}{kolom2}
\newcommand{\ttdkol}[3]{\begin{minipage}[t]{0.46\textwidth}\centering #1\\[2.2cm]\textbf{\underline{#2}}\if\relax\detokenize{#3}\relax\else\\ NIM. #3\fi\end{minipage}}
\newcommand{\ttdkolx}[3]{\begin{minipage}[t]{0.46\textwidth}\centering #1\\[2.2cm]\textbf{\underline{#2}}\if\relax\detokenize{#3}\relax\else\\ #3\fi\end{minipage}}
\newcommand{\baristtd}[2]{\par\vspace{0.6em}\noindent\begingroup\singlespacing\begin{minipage}{\textwidth}\noindent #1\hfill #2\end{minipage}\endgroup\par}
\newcommand{\baristtdsatu}[1]{\par\vspace{0.6em}\noindent\begingroup\singlespacing\hfill #1\endgroup\par}
\newcommand{\baristtdtengah}[1]{\par\vspace{0.6em}\noindent\begingroup\singlespacing\centering #1\par\endgroup}
\newcommand{\ttdkolm}[3]{\begin{minipage}[t]{0.46\textwidth}\centering #1\\[0.25cm]\materai\\[0.25cm]\textbf{\underline{#2}}\if\relax\detokenize{#3}\relax\else\\ #3\fi\end{minipage}}
\newcommand{\tglttd}[1]{\par\vspace{0.4em}\begingroup\singlespacing\hfill #1\par\endgroup}
\newcommand{\materai}{\fbox{\parbox[c][1.6cm][c]{2.2cm}{\centering\footnotesize Meterai\\Rp10.000}}}
\endinput
