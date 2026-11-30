import {describe,expect,it} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {ItemArt,itemArtId} from './ItemArt';
describe('item art',()=>{
 const ids=['fire-stone','water-stone','thunder-stone','leaf-stone','moon-stone','venusaurite','charizardite-x','charizardite-y','blastoisinite','reforge-fragment','gold-coin','arena-coin','tm-disc','mega-pass','bag-expander'];
 it('maps all uploaded assets to their exact public URL',()=>{
  for(const id of ids){expect(itemArtId(id)).toBe(id);expect(renderToStaticMarkup(<ItemArt id={id}/>)).toContain('/assets/'+id+'.webp');}
 });
 it('shares the disc for TM01–TM50 only; unknown items keep their fallback',()=>{
  for(let i=1;i<=50;i++)expect(itemArtId('tm'+String(i).padStart(2,'0'))).toBe('tm-disc');
  expect(itemArtId('tm00')).toBeNull();expect(itemArtId('tm51')).toBeNull();
  expect(renderToStaticMarkup(<ItemArt id="unknown" fallback="fa-circle"/>)).toContain('fa-circle');
 });
});
