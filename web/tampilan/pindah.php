<details class="pindah"><summary>Pindah pihak</summary><div>
<ul><?php foreach ($pintu as $p): ?><li><a href="<?= e($p['alamat']) ?>"<?= $p['ini'] ? ' aria-current="true"' : '' ?>><?= e($p['nama']) ?><?= $p['ini'] ? ' <span>sedang dibuka</span>' : ($p['giliran'] ? ' <span>gilirannya sekarang</span>' : '') ?></a></li><?php endforeach ?></ul>
<p>Di purwarupa ini semua pihak ada di satu laptop. Aslinya, tiap pihak membuka webnya di komputernya sendiri.</p>
</div></details>
