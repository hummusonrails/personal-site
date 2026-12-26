# mruby 4.1.1 and WASI SDK 35. No I/O, process, socket or JS bridge.
MRuby::CrossBuild.new('microphone') do |conf|
  conf.toolchain :wasi
  conf.cc.flags << '-Oz'
  conf.cc.defines << 'MRB_NO_STDIO'
  conf.gem core: 'mruby-compiler'
  %w[array enum hash numeric string].each do |kind|
    conf.gem core: "mruby-#{kind}-ext"
  end
end
